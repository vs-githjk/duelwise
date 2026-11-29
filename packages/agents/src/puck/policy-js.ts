import { BIN_X, BIN_Y, OBS_FEATURES } from '@duelwise/core/src/games/puck/encode'
import { detTanh } from './exp'

// The Glasscut policy in plain JavaScript: read the shipped .onnx weights and run the net (23 features, two 256 wide
// tanh layers, one actor layer of 11 + 9 logits) with no onnxruntime. The page and the server both run this, so the
// logits, and the target bins sampled from them, are the same bits in every engine: matrix products are float64
// multiply-add in a fixed loop order (JavaScript has no fused multiply-add), every layer output goes through
// Math.fround, and the activation is detTanh (exp.ts), not the engine's. Ported from the Arrival.Space build
// (glasscut-core.mjs), which measured it against onnxruntime within 1e-4.

export interface PuckPolicy {
  hidden: number
  w0: Float32Array
  b0: Float32Array
  w1: Float32Array
  b1: Float32Array
  wa: Float32Array
  ba: Float32Array
}

// ---------------------------------------------------------------- a minimal protobuf walker (ModelProto, GraphProto, nodes, float initializers)

type Field = [number, number | Uint8Array]

function readVarint(b: Uint8Array, p: { i: number }): number {
  let r = 0
  let mul = 1
  for (;;) {
    if (p.i >= b.length) throw new Error('onnx: truncated file')
    const x = b[p.i++]!
    r += (x & 127) * mul
    if (!(x & 128)) break
    mul *= 128
    if (mul > 2 ** 63) throw new Error('onnx: bad varint')
  }
  return r
}

function pbFields(b: Uint8Array): Field[] {
  const p = { i: 0 }
  const out: Field[] = []
  while (p.i < b.length) {
    const key = readVarint(b, p)
    const f = Math.floor(key / 8)
    const w = key % 8
    if (f === 0) throw new Error('onnx: bad field number')
    if (w === 0) out.push([f, readVarint(b, p)])
    else if (w === 2) {
      const n = readVarint(b, p)
      if (p.i + n > b.length) throw new Error('onnx: truncated file')
      out.push([f, b.subarray(p.i, p.i + n)])
      p.i += n
    } else if (w === 5 || w === 1) {
      const n = w === 5 ? 4 : 8
      if (p.i + n > b.length) throw new Error('onnx: truncated file')
      out.push([f, b.subarray(p.i, p.i + n)])
      p.i += n
    } else throw new Error(`onnx: unsupported wire type ${w}`)
  }
  return out
}

function bytesField(f: Field | undefined): Uint8Array {
  if (!f || typeof f[1] === 'number') return new Uint8Array(0)
  return f[1]
}

function utf8(u8: Uint8Array): string {
  let s = ''
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]!)
  return s
}

function packedInts(entries: Field[]): number[] {
  const out: number[] = []
  for (const [, v] of entries) {
    if (typeof v === 'number') out.push(v)
    else {
      const p = { i: 0 }
      while (p.i < v.length) out.push(readVarint(v, p))
    }
  }
  return out
}

interface Tensor {
  name: string
  dims: number[]
  dtype: number
  raw: Uint8Array | null
}

function tensorOf(bytes: Uint8Array): Tensor {
  const f = pbFields(bytes)
  const dims = packedInts(f.filter((a) => a[0] === 1))
  const dtype = (f.find((a) => a[0] === 2) ?? [0, 0])[1] as number
  const nameF = f.find((a) => a[0] === 8)
  const raw = f.find((a) => a[0] === 9)
  const fl = f.filter((a) => a[0] === 4)
  if (f.some((a) => a[0] === 13)) throw new Error('onnx: external tensor data is not supported')
  let bytesRaw: Uint8Array | null = null
  if (raw) bytesRaw = bytesField(raw)
  else if (fl.length) {
    const parts = fl.map((a) => bytesField(a))
    let total = 0
    for (const v of parts) total += v.length
    bytesRaw = new Uint8Array(total)
    let off = 0
    for (const v of parts) {
      bytesRaw.set(v, off)
      off += v.length
    }
  }
  return { name: nameF ? utf8(bytesField(nameF)) : '', dims, dtype, raw: bytesRaw }
}

function floats(t: Tensor): Float32Array {
  if (t.dtype !== 1 || !t.raw) throw new Error(`onnx: tensor ${t.name} is not float32`)
  const n = Math.floor(t.raw.length / 4)
  const want = t.dims.reduce((a, b) => a * b, 1)
  if (n !== want || t.raw.length % 4 !== 0) throw new Error(`onnx: tensor ${t.name} holds ${n} floats, its shape says ${want}`)
  const out = new Float32Array(n)
  const dv = new DataView(t.raw.buffer, t.raw.byteOffset, t.raw.byteLength)
  for (let i = 0; i < n; i++) out[i] = dv.getFloat32(i * 4, true)
  return out
}

function int64s(t: Tensor): number[] {
  if (!t.raw || t.raw.length % 8 !== 0) throw new Error('onnx: bad int64 tensor')
  const n = t.raw.length / 8
  const dv = new DataView(t.raw.buffer, t.raw.byteOffset, t.raw.byteLength)
  const out: number[] = []
  for (let i = 0; i < n; i++) out.push(Number(dv.getBigInt64(i * 8, true)))
  return out
}

interface Node {
  op: string
  inputs: string[]
  outputs: string[]
  attrs: Record<string, Tensor | number | Uint8Array | null>
}

/**
 * Parses a shipped Glasscut policy .onnx and checks the graph is the one this file runs:
 * input(23) -> Gemm, Tanh, Gemm, Tanh, actor Gemm of 20 split 11 + 9. Anything else (a truncated file, another game's net,
 * another architecture) throws.
 */
export function parsePolicy(bytes: Uint8Array | ArrayBuffer): PuckPolicy {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  const model = pbFields(u8)
  const graphF = model.find((a) => a[0] === 7)
  if (!graphF) throw new Error('onnx: no graph')
  const nodes: Node[] = []
  const inits: Record<string, Tensor> = {}
  for (const [g, x] of pbFields(bytesField(graphF))) {
    if (g === 1) {
      const n = pbFields(x as Uint8Array)
      const attrs: Node['attrs'] = {}
      for (const [, av] of n.filter((a) => a[0] === 5)) {
        const q = pbFields(av as Uint8Array)
        const an = utf8(bytesField(q.find((z) => z[0] === 1)))
        const tt = q.find((z) => z[0] === 5)
        const iv = q.find((z) => z[0] === 3)
        const fv = q.find((z) => z[0] === 2)
        attrs[an] = tt ? tensorOf(bytesField(tt)) : iv ? iv[1] : fv ? fv[1] : null
      }
      nodes.push({
        op: utf8(bytesField(n.find((a) => a[0] === 4))),
        inputs: n.filter((a) => a[0] === 1).map((a) => utf8(bytesField(a))),
        outputs: n.filter((a) => a[0] === 2).map((a) => utf8(bytesField(a))),
        attrs,
      })
    } else if (g === 5) {
      const t = tensorOf(x as Uint8Array)
      inits[t.name] = t
    }
  }
  const ops = nodes.map((n) => n.op).join(',')
  const expected = 'Gemm,Tanh,Gemm,Tanh,Gemm,Gemm,Constant,Squeeze,Constant,Split'
  if (ops !== expected) throw new Error(`onnx: unexpected graph [${ops}], expected [${expected}]`)
  const g0 = nodes[0]!
  const g1 = nodes[2]!
  const ga = nodes[4]!
  for (const g of [g0, g1, ga]) if (Number(g.attrs.transB) !== 1) throw new Error('onnx: Gemm without transB=1')
  if (nodes[1]!.inputs[0] !== g0.outputs[0] || g1.inputs[0] !== nodes[1]!.outputs[0] || nodes[3]!.inputs[0] !== g1.outputs[0] || ga.inputs[0] !== nodes[3]!.outputs[0]) {
    throw new Error('onnx: layers are not chained as expected')
  }
  const split = nodes[8]!.attrs.value
  if (split === null || typeof split !== 'object' || !('dims' in split)) throw new Error('onnx: no action split')
  const sizes = int64s(split)
  if (sizes.length !== 2 || sizes[0] !== BIN_X || sizes[1] !== BIN_Y) throw new Error(`onnx: action split is not [${BIN_X}, ${BIN_Y}]: ${sizes}`)
  const w0 = inits[g0.inputs[1]!]
  const b0 = inits[g0.inputs[2]!]
  const w1 = inits[g1.inputs[1]!]
  const b1 = inits[g1.inputs[2]!]
  const wa = inits[ga.inputs[1]!]
  const ba = inits[ga.inputs[2]!]
  if (!w0 || !b0 || !w1 || !b1 || !wa || !ba) throw new Error('onnx: missing weights')
  const H = w0.dims[0]!
  if (w0.dims[1] !== OBS_FEATURES) throw new Error(`onnx: policy takes ${w0.dims[1]} features, expected ${OBS_FEATURES}`)
  if (w1.dims[0] !== H || w1.dims[1] !== H || wa.dims[0] !== BIN_X + BIN_Y || wa.dims[1] !== H) throw new Error('onnx: unexpected layer sizes')
  if (b0.dims[0] !== H || b1.dims[0] !== H || ba.dims[0] !== BIN_X + BIN_Y) throw new Error('onnx: unexpected bias sizes')
  return { hidden: H, w0: floats(w0), b0: floats(b0), w1: floats(w1), b1: floats(b1), wa: floats(wa), ba: floats(ba) }
}

// ---------------------------------------------------------------- the net

function dense(w: Float32Array, b: Float32Array, x: Float32Array, nIn: number, nOut: number, out: Float32Array, act: boolean): void {
  for (let o = 0; o < nOut; o++) {
    let sum = b[o]!
    const base = o * nIn
    for (let i = 0; i < nIn; i++) sum += w[base + i]! * x[i]!
    out[o] = Math.fround(act ? detTanh(sum) : sum)
  }
}

/** Raw action logits for one 23-feature observation: x (11 bins) and y (9 bins). */
export function policyLogits(p: PuckPolicy, features: Float32Array): { x: Float32Array; y: Float32Array } {
  if (features.length !== OBS_FEATURES) throw new RangeError(`puck policy: expected ${OBS_FEATURES} features, got ${features.length}`)
  const H = p.hidden
  const h1 = new Float32Array(H)
  const h2 = new Float32Array(H)
  const a = new Float32Array(BIN_X + BIN_Y)
  dense(p.w0, p.b0, features, OBS_FEATURES, H, h1, true)
  dense(p.w1, p.b1, h1, H, H, h2, true)
  dense(p.wa, p.ba, h2, H, BIN_X + BIN_Y, a, false)
  return { x: a.slice(0, BIN_X), y: a.slice(BIN_X) }
}
