import { useEffect, useState } from 'react'
import { runVector, type Mismatch, type VectorFile } from '@duelwise/core/src/games/puck/vectors-lib'
import file from '@duelwise/core/src/games/puck/vectors.json'
import oppVectors from '@duelwise/core/src/games/puck/opponent-vectors.json'
import golden from '@duelwise/agents/src/puck/policy-golden.json'
import { puckModelPath } from '@duelwise/agents/src/puck/brain'
import { parsePolicy, policyLogits, type PuckPolicy } from '@duelwise/agents/src/puck/policy-js'
import type { Level } from '@duelwise/core/src/product'
import { VECTOR_LEVELS, VECTOR_SEEDS, playVector } from '../games/puck/sync-vectors'

type State = { phase: 'running'; done: number } | { phase: 'pass' | 'fail'; done: number; bad: Mismatch[]; ms: number }

const vectors = file as unknown as VectorFile

interface OppResult {
  streams: number
  streamsMatched: number
  logits: number
  logitsMatched: number
  ms: number
  engine: string
  /** The first differing tick (code streams) or entry (logits), with both values, so a cross-engine mismatch can be reported exactly. */
  error?: string
  first: { kind: 'stream'; id: string; tick: number; want: unknown; got: unknown } | { kind: 'logits'; entry: number; level: string; index: number; want: string; got: string } | null
}
type OppState = { phase: 'running' } | { phase: 'pass' | 'fail'; result: OppResult }

const hex = (f: Float32Array) => Array.from(new Uint8Array(f.buffer, f.byteOffset, f.byteLength), (b) => b.toString(16).padStart(2, '0')).join('')

async function loadPolicy(level: Level): Promise<PuckPolicy | undefined> {
  const path = puckModelPath(level)
  if (path === null) return undefined
  const res = await fetch(`/${path}`)
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return parsePolicy(new Uint8Array(await res.arrayBuffer()))
}

/** The synchronous opponent's code stream for 4 levels x 2 seeds, and the network's logits on the 60 golden observations, against the bits Bun committed. */
async function runOpponent(): Promise<OppResult> {
  const t0 = performance.now()
  const policies = {} as Record<Level, PuckPolicy | undefined>
  for (const lv of VECTOR_LEVELS) policies[lv] = await loadPolicy(lv)
  const want = oppVectors as unknown as Record<string, { codes: [number, number][]; ticks: number }>
  let streamsMatched = 0
  let streams = 0
  let first: OppResult['first'] = null
  for (const lv of VECTOR_LEVELS) {
    for (const seed of VECTOR_SEEDS) {
      streams++
      const id = `${lv}:${seed}`
      const got = playVector(seed, lv, policies[lv])
      const w = want[id]!
      let same = got.ticks === w.ticks && got.codes.length === w.codes.length
      let at = -1
      if (same) for (let i = 0; i < w.codes.length; i++) if (got.codes[i]![0] !== w.codes[i]![0] || got.codes[i]![1] !== w.codes[i]![1]) { same = false; at = i; break }
      if (same) streamsMatched++
      else if (first === null) {
        const i = at >= 0 ? at : Math.min(got.codes.length, w.codes.length)
        first = { kind: 'stream', id, tick: (w.codes[i] ?? got.codes[i] ?? [got.ticks])[0]!, want: w.codes[i] ?? `ticks ${w.ticks}`, got: got.codes[i] ?? `ticks ${got.ticks}` }
      }
      await new Promise((r) => setTimeout(r, 0))
    }
  }
  const entries = (golden as unknown as { entries: { level: Level; obs: number[]; logits: string }[] }).entries
  let logitsMatched = 0
  entries.forEach((e, n) => {
    const out = policyLogits(policies[e.level]!, Float32Array.from(e.obs))
    const all = new Float32Array(20)
    all.set(out.x, 0)
    all.set(out.y, 11)
    const got = hex(all)
    if (got === e.logits) logitsMatched++
    else if (first === null || first.kind === 'stream') {
      let index = 0
      while (index < 20 && got.slice(index * 8, index * 8 + 8) === e.logits.slice(index * 8, index * 8 + 8)) index++
      if (first === null) first = { kind: 'logits', entry: n, level: e.level, index, want: e.logits.slice(index * 8, index * 8 + 8), got: got.slice(index * 8, index * 8 + 8) }
    }
  })
  return { streams, streamsMatched, logits: entries.length, logitsMatched, ms: Math.round(performance.now() - t0), engine: navigator.userAgent, first }
}

/** Dev-only: replays the 300 committed air hockey matches in this browser and prints pass or fail (open /dev/puck-vectors on a phone). Below it, the opponent's committed code streams and network logits. */
export default function PuckVectors() {
  const [state, setState] = useState<State>({ phase: 'running', done: 0 })
  const [opp, setOpp] = useState<OppState>({ phase: 'running' })
  useEffect(() => {
    let dead = false
    const bad: Mismatch[] = []
    const t0 = performance.now()
    let i = 0
    const tick = (): void => {
      if (dead) return
      const end = Math.min(i + 10, vectors.vectors.length)
      for (; i < end; i++) {
        const v = vectors.vectors[i]!
        const got = runVector(v)
        for (const f of ['frames', 'hash', 'trace', 'winner'] as const) {
          if (got[f] !== v.expect[f]) bad.push({ id: v.id, field: f, want: v.expect[f], got: got[f] })
        }
        if (got.score[0] !== v.expect.score[0] || got.score[1] !== v.expect.score[1]) bad.push({ id: v.id, field: 'score', want: v.expect.score, got: got.score })
      }
      if (i < vectors.vectors.length) {
        setState({ phase: 'running', done: i })
        setTimeout(tick, 0)
      } else {
        setState({ phase: bad.length === 0 ? 'pass' : 'fail', done: i, bad, ms: Math.round(performance.now() - t0) })
        // The opponent run starts after the sim vectors, so the two never share the main thread's time.
        runOpponent().then(
          (result) => { if (!dead) setOpp({ phase: result.streamsMatched === result.streams && result.logitsMatched === result.logits ? 'pass' : 'fail', result }) },
          (e: unknown) => { if (!dead) setOpp({ phase: 'fail', result: { streams: 8, streamsMatched: 0, logits: 0, logitsMatched: 0, ms: 0, engine: navigator.userAgent, first: null, error: String(e) } }) },
        )
      }
    }
    setTimeout(tick, 0)
    return () => { dead = true }
  }, [])
  const total = vectors.vectors.length
  const wrong = state.phase === 'running' ? 0 : new Set(state.bad.map((b) => b.id)).size
  return (
    <section className="grid gap-3 py-6">
      <h1 className="font-display text-display-md">Air hockey determinism check</h1>
      <p className="text-muted" data-testid="pv-state" data-state={state.phase}>
        {state.phase === 'running' ? `Running ${state.done} of ${total}` : state.phase === 'pass' ? `PASS: ${total} of ${total} matches identical` : `FAIL: ${wrong} of ${total} matches differ`}
      </p>
      <pre className="overflow-x-auto rounded-control bg-surface-2 p-3 font-mono text-xs" data-testid="pv-result">
        {state.phase === 'running' ? '' : JSON.stringify({ matched: total - wrong, total, ms: state.ms, engine: navigator.userAgent, mismatches: state.bad.slice(0, 10) }, null, 2)}
      </pre>
      <p className="text-muted" data-testid="pv-opp-state" data-state={opp.phase}>
        {opp.phase === 'running' ? 'Opponent vectors waiting' : opp.phase === 'pass' ? 'PASS: opponent code streams and network logits identical' : 'FAIL: the opponent differs from the committed bits'}
      </p>
      <pre className="overflow-x-auto rounded-control bg-surface-2 p-3 font-mono text-xs" data-testid="pv-opp-result">
        {opp.phase === 'running' ? '' : JSON.stringify(opp.result, null, 2)}
      </pre>
    </section>
  )
}
