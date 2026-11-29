import { describe, expect, test } from 'bun:test'
import { NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import { puckCore } from '@duelwise/core/src/games/puck/core'
import { replay } from '@duelwise/core/src/replay'
import type { MatchRecordV1 } from '@duelwise/core/src/match-record'
import type { Level } from '@duelwise/core/src/product'
import { makeRng } from '@duelwise/core/src/rng'
import puckRegistry from '@duelwise/agents/registry/puck.json'
import { checkAgentMoves, SERVER_CHECKED, checkBudgetMs } from './agent-check'
import { checkPuckMoves, PUCK_CHECK_BUDGET_MS } from './puck-check'
import { loadFromPublic, playRecord } from './puck-check-play'

// The server's Glasscut check: it rebuilds the opponent from the record's seed and level (the same synchronous opponent the page
// runs, from the shipped network bytes with no onnxruntime), feeds the person's held codes from the record, and compares the
// code it plays on seat 1 with the record's on every tick.

const LEVELS: Level[] = ['easy', 'medium', 'hard', 'champion']
const FIXED_SEEDS = [11, 4242, 90210, 7, 31337, 2026, 55, 808, 1999, 123456]
const opts = { loadModel: loadFromPublic }
const clone = (r: MatchRecordV1): MatchRecordV1 => ({ ...r, actions: r.actions.map((a) => [...a] as MatchRecordV1['actions'][number]) })

/** The record's seat 1 entries that are real decisions (a code other than NO_INPUT). */
const decisions = (r: MatchRecordV1) => r.actions.map((a, i) => ({ a, i })).filter(({ a }) => a[1] === 1 && a[2] !== NO_INPUT)
/** What a tamper that keeps the replay valid needs: the core's own result and hash for the edited inputs. */
function resealed(r: MatchRecordV1): MatchRecordV1 {
  let out = replay(r)
  // An edit can end the match earlier: cut the entries after the new end, as a careful forger would.
  const cut = /first at tick (\d+)/.exec(out.error ?? '')
  const kept = cut ? { ...r, actions: r.actions.filter((x) => x[0] < Number(cut[1])) } : r
  out = cut ? replay(kept) : out
  return { ...kept, result: out.result ?? r.result, finalHash: out.finalHash || r.finalHash }
}
const tickOf = (reason: string): number => Number(/tick (\d+)/.exec(reason)?.[1])

describe('the check is wired in', () => {
  test('puck is a server-checked game with its own, larger budget', () => {
    expect(SERVER_CHECKED).toContain('puck')
    expect(PUCK_CHECK_BUDGET_MS).toBe(20_000)
    expect(checkBudgetMs('puck', 'champion')).toBe(PUCK_CHECK_BUDGET_MS)
    expect(checkBudgetMs('puck', 'easy')).toBe(PUCK_CHECK_BUDGET_MS)
  })

  test('checkAgentMoves routes puck to the held-input check', async () => {
    const { record } = await playRecord('medium', 11)
    expect(await checkAgentMoves(record, { makeAgent: async () => { throw new Error('the turn loop must not run') }, puck: opts })).toEqual({ kind: 'verified' })
  })
})

describe('parity: honest headless matches are verified, and the record says what the server plays', () => {
  const seeds: number[] = [...FIXED_SEEDS]
  const rng = makeRng(20261129)
  for (let i = 0; i < 30; i++) seeds.push(1 + Math.floor(rng.float() * 2_000_000_000))
  for (let i = 0; i < 40; i++) {
    const level = LEVELS[i % 4]!
    const seed = seeds[i]!
    test(`${level} seed ${seed}`, async () => {
      const { record, match } = await playRecord(level, seed)
      expect(replay(record).ok).toBe(true)
      expect(await checkPuckMoves(record, opts)).toEqual({ kind: 'verified' })
      expect(record.result).toEqual(puckCore.result(match.s)!)
    }, 60_000)
  }
})

describe('tamper', () => {
  test('(a) one seat 1 code changed at one decision tick is forged, and names that tick', async () => {
    const { record } = await playRecord('champion', 11)
    const d = decisions(record)
    expect(d.length).toBeGreaterThan(50)
    const pick = d[Math.floor(d.length / 2)]!
    const bad = clone(record)
    bad.actions[pick.i]![2] = (pick.a[2] + 1031) % NO_INPUT
    const out = await checkPuckMoves(bad, opts)
    expect(out.kind).toBe('forged')
    expect(tickOf((out as { reason: string }).reason)).toBe(pick.a[0])
  })

  test('(b) every seat 1 code shifted one tick later is forged', async () => {
    const { record } = await playRecord('hard', 4242)
    const bad = clone(record)
    for (const a of bad.actions) if (a[1] === 1) a[0] += 1
    bad.actions.sort((x, y) => x[0] - y[0])
    expect((await checkPuckMoves(bad, opts)).kind).toBe('forged')
  })

  test('(c) one seat 1 decision dropped is forged', async () => {
    const { record } = await playRecord('medium', 4242)
    const d = decisions(record)
    const drop = d[Math.floor(d.length / 3)]!
    const bad = clone(record)
    bad.actions.splice(drop.i, 1)
    const out = await checkPuckMoves(bad, opts)
    expect(out.kind).toBe('forged')
    expect(tickOf((out as { reason: string }).reason)).toBeGreaterThanOrEqual(drop.a[0])
  })

  test('(d) the person edited mid-match and the result recomputed so replay() passes: forged, the opponent no longer matches', async () => {
    const { record } = await playRecord('champion', 90210)
    const bad = clone(record)
    const from = bad.actions.find((a) => a[0] > 400 && a[1] === 0 && a[2] !== NO_INPUT)![0]
    for (const a of bad.actions) if (a[1] === 0 && a[0] >= from && a[2] !== NO_INPUT) a[2] = (a[2] + 5 * 1024 + 7 * 13) % NO_INPUT
    const sealed = resealed(bad)
    expect(replay(sealed).ok).toBe(true)
    expect((await checkPuckMoves(sealed, opts)).kind).toBe('forged')
  })

  test('(j) a real code put on a tick where the opponent holds is forged at that exact tick, mid-match and in the last ticks', async () => {
    // The opponent decides on every other tick and holds between; a check that compared only decision ticks (or only skipped NO_INPUT entries) would let the AI mallet be moved on a hold tick.
    const { record, ticks } = await playRecord('champion', 11)
    const holds = record.actions.map((a, i) => ({ a, i })).filter(({ a }) => a[1] === 1 && a[2] === NO_INPUT)
    expect(holds.length).toBeGreaterThan(1000)
    const code = decisions(record).find(({ a }) => a[0] > 2000)!.a[2]
    const late = holds.filter(({ a }) => a[0] >= ticks - 10).pop()!
    const picks = [holds[Math.floor(holds.length / 2)]!, late]
    expect(late.a[0]).toBeGreaterThanOrEqual(ticks - 10)
    for (const pick of picks) {
      const bad = clone(record)
      bad.actions[pick.i]![2] = code
      const sealed = resealed(bad)
      expect(replay(sealed).ok).toBe(true)
      const out = await checkPuckMoves(sealed, opts)
      expect(out.kind).toBe('forged')
      expect(tickOf((out as { reason: string }).reason)).toBe(pick.a[0])
    }
  }, 60_000)

  test('(e) an edited score is refused by replay(), so it never reaches the check', async () => {
    const { record } = await playRecord('hard', 7)
    const bad = { ...record, result: { ...record.result, score: [7, 0] as [number, number], winner: 0 as const } }
    expect(replay(bad).ok).toBe(false)
  })
})

describe('what the check refuses to call verified or forged', () => {
  test('(g) a level whose model is missing is unverified, never forged', async () => {
    const { record } = await playRecord('hard', 11)
    const out = await checkPuckMoves(record, { loadModel: async () => { throw new Error('model file missing') } })
    expect(out).toMatchObject({ kind: 'unverified', reason: expect.stringContaining('model file missing') })
  })

  test('a foreign file where the network should be is unverified', async () => {
    const { record } = await playRecord('hard', 11)
    expect((await checkPuckMoves(record, { loadModel: async () => new Uint8Array([1, 2, 3, 4]) })).kind).toBe('unverified')
  })

  test('a level the registry has no measured network for (a preview) is unverified', async () => {
    const { record } = await playRecord('hard', 11)
    const reg = JSON.parse(JSON.stringify(puckRegistry)) as { levels: Record<string, unknown> }
    delete reg.levels.hard
    const out = await checkPuckMoves(record, { ...opts, registry: reg as never })
    expect(out).toMatchObject({ kind: 'unverified', reason: expect.stringContaining('preview') })
  })

  test('a core or agent version the server does not serve is unverified', async () => {
    const { record } = await playRecord('medium', 11)
    expect((await checkPuckMoves({ ...record, coreVersion: 'puck-1' }, opts)).kind).toBe('unverified')
    expect((await checkPuckMoves({ ...record, agent: { ...record.agent, version: 'v0' } }, opts)).kind).toBe('unverified')
  })

  test('only a person in seat 0 can be checked', async () => {
    const { record } = await playRecord('easy', 11)
    expect((await checkPuckMoves({ ...record, humanSeat: 1 }, opts)).kind).toBe('unverified')
  })

  test('(h) a time budget that runs out is unverified, never forged', async () => {
    const { record } = await playRecord('champion', 11)
    let t = 0
    const out = await checkPuckMoves(record, { ...opts, budgetMs: 1, now: () => (t += 50) })
    expect(out).toMatchObject({ kind: 'unverified', reason: expect.stringContaining('time') })
  })

  test('an engine mismatch can be mapped to unverified (the first-week setting) and is reported with its tick', async () => {
    const { record } = await playRecord('champion', 11)
    const d = decisions(record)
    const pick = d[Math.floor(d.length / 2)]!
    const bad = clone(record)
    bad.actions[pick.i]![2] = (pick.a[2] + 1031) % NO_INPUT
    const seen: { level: string; tick: number }[] = []
    const out = await checkPuckMoves(bad, { ...opts, mismatchAs: 'unverified', onMismatch: (m) => seen.push({ level: m.level, tick: m.tick }) })
    expect(out.kind).toBe('unverified')
    expect(seen).toEqual([{ level: 'champion', tick: pick.a[0] }])
  })
})
