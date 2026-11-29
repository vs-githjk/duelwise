import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { stepState } from '@duelwise/core/src/games/puck/core'
import { LEVEL_MALLET, NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import { OBS_FEATURES } from '@duelwise/core/src/games/puck/encode'
import { createState } from '@duelwise/core/src/games/puck/state'
import { makeRng } from '@duelwise/core/src/rng'
import { OrtSession } from '../runtime/ort-session'
import { createGameAgent } from './agent'
import { detTanh } from './exp'
import { parsePolicy, policyLogits } from './policy-js'
import { liveObs } from './view'

const ROOT = join(import.meta.dir, '../../../..')
const PUBLIC = join(ROOT, 'apps/web/public/agents/puck')
const MODELS = {
  medium: join(PUBLIC, 'v2/medium.onnx'),
  hard: join(PUBLIC, 'v1/hard.onnx'),
  champion: join(PUBLIC, 'v1/champion.onnx'),
} as const
const PREVIEW = join(import.meta.dir, '../../test-fixtures/puck-preview.onnx')
const bytesOf = (path: string) => new Uint8Array(readFileSync(path))
const bitsOf = (f: Float32Array) => Buffer.from(f.buffer, f.byteOffset, f.byteLength).toString('hex')

/** Real decision inputs: matches played by the agent code itself (preview network, seat 0 holds still), every 15th decision. */
async function realObservations(count: number): Promise<Float32Array[]> {
  const all: Float32Array[] = []
  for (const seed of [11, 22, 33]) {
    const agent = await createGameAgent('champion', { seat: 1, modelBytes: bytesOf(PREVIEW), onDecision: (t) => all.push(t.seen) })
    agent.reset(seed)
    const s = createState(seed, { limits: [null, LEVEL_MALLET.champion] })
    let held = NO_INPUT
    for (let i = 0; i < 1800 && s.matchOver === 0; i++) {
      const [code] = await agent.act(liveObs(s, 1), { frame: s.frame })
      if (code !== NO_INPUT) held = code!
      stepState(s, [NO_INPUT, held])
    }
    agent.dispose()
  }
  const out: Float32Array[] = []
  for (let i = 0; i < all.length && out.length < count; i += 15) out.push(all[i]!)
  return out
}

describe('policyLogits from the shipped onnx bytes', () => {
  test('matches OrtSession within 1e-4 on 180 real observations for medium, hard and champion', async () => {
    const obs = await realObservations(180)
    expect(obs.length).toBe(180)
    let worst = 0
    for (const [level, path] of Object.entries(MODELS)) {
      const bytes = bytesOf(path)
      const policy = parsePolicy(bytes)
      const session = await OrtSession.create(bytes)
      for (const o of obs) {
        const heads = Object.values(await session.run(session.inputNames[0]!, o, [1, OBS_FEATURES]))
        const mine = policyLogits(policy, o)
        expect(mine.x.length).toBe(11)
        expect(mine.y.length).toBe(9)
        for (let i = 0; i < 11; i++) worst = Math.max(worst, Math.abs(mine.x[i]! - heads[0]![i]!))
        for (let i = 0; i < 9; i++) worst = Math.max(worst, Math.abs(mine.y[i]! - heads[1]![i]!))
      }
      expect(worst, level).toBeLessThan(1e-4)
      await session.dispose()
    }
    console.log(`policy-js vs ORT: ${obs.length * 3} observations, worst abs diff ${worst.toExponential(2)}`)
  })
})

describe('detTanh', () => {
  test('is within 2 ulp of Math.tanh on 100k seeded inputs in [-20, 20]', () => {
    const rng = makeRng(20261129)
    const f64 = new Float64Array(1)
    const u64 = new BigInt64Array(f64.buffer)
    const ordered = (x: number): bigint => {
      f64[0] = x
      const b = u64[0]!
      return b < 0n ? -(b & 0x7fffffffffffffffn) : b
    }
    let worst = 0n
    for (let i = 0; i < 100_000; i++) {
      const x = rng.float() * 40 - 20
      const d = ordered(detTanh(x)) - ordered(Math.tanh(x))
      const a = d < 0n ? -d : d
      if (a > worst) worst = a
    }
    expect(Number(worst)).toBeLessThanOrEqual(2)
  })
  test('is odd, exact at 0, and exactly plus or minus 1 at the clamp and beyond', () => {
    expect(detTanh(0)).toBe(0)
    expect(detTanh(20)).toBe(1)
    expect(detTanh(-20)).toBe(-1)
    expect(detTanh(1e9)).toBe(1)
    expect(detTanh(-1e9)).toBe(-1)
    expect(detTanh(0.3)).toBe(-detTanh(-0.3))
  })
})

interface Golden {
  entries: { level: keyof typeof MODELS; obs: number[]; logits: string }[]
}
const GOLDEN = JSON.parse(readFileSync(join(import.meta.dir, 'policy-golden.json'), 'utf8')) as Golden

describe('golden logits', () => {
  test('equal the committed bits exactly (the same bytes in every engine)', () => {
    expect(GOLDEN.entries.length).toBeGreaterThanOrEqual(60)
    const policies = Object.fromEntries(Object.entries(MODELS).map(([l, p]) => [l, parsePolicy(bytesOf(p))]))
    for (const e of GOLDEN.entries) {
      const out = policyLogits(policies[e.level]!, Float32Array.from(e.obs))
      const all = new Float32Array(20)
      all.set(out.x, 0)
      all.set(out.y, 11)
      expect(bitsOf(all)).toBe(e.logits)
    }
  })
})

describe('parsePolicy rejects what it cannot trust', () => {
  test('a truncated file throws', () => {
    const bytes = bytesOf(MODELS.medium)
    expect(() => parsePolicy(bytes.subarray(0, Math.floor(bytes.length / 2)))).toThrow()
    expect(() => parsePolicy(bytes.subarray(0, 40))).toThrow()
  })
  test('a foreign onnx file and random bytes throw', () => {
    const dir = join(import.meta.dir, '../../test-fixtures')
    expect(() => parsePolicy(bytesOf(join(dir, 'arena-v2-hard-b2.onnx')))).toThrow()
    expect(() => parsePolicy(bytesOf(join(dir, 'fighter-v2-hard-b4.onnx')))).toThrow()
    const rng = makeRng(7)
    const junk = new Uint8Array(500)
    for (let i = 0; i < junk.length; i++) junk[i] = Math.floor(rng.float() * 256)
    expect(() => parsePolicy(junk)).toThrow()
    expect(() => parsePolicy(new Uint8Array(0))).toThrow()
  })
})

describe('policy-js.ts source', () => {
  test('uses no Math call outside floor, round, abs, min, max, fround, imul, sqrt and never the engine tanh or exp', () => {
    const src = readFileSync(join(import.meta.dir, 'policy-js.ts'), 'utf8')
    expect(src).not.toContain('Math.tanh')
    expect(src).not.toContain('Math.exp')
    const used = [...src.matchAll(/Math\.(\w+)/g)].map((m) => m[1]!)
    const allowed = new Set(['floor', 'round', 'abs', 'min', 'max', 'fround', 'imul', 'sqrt'])
    expect(used.filter((n) => !allowed.has(n))).toEqual([])
  })
})
