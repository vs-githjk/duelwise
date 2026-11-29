import { describe, expect, test } from 'bun:test'
import { GRID, NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import { createBot } from '@duelwise/core/src/games/puck/bots'
import { observe, puckCore } from '@duelwise/core/src/games/puck/core'
import { unitToCell } from '@duelwise/core/src/games/puck/input'
import { replay } from '@duelwise/core/src/replay'
import { RATED_NOT_OPEN } from '@duelwise/core/src/rated-path'
import type { Level } from '@duelwise/core/src/product'
import { beginSession, createMatchRecorder } from '../../lib/match-recorder'
import { leftRatedLine, resignRated } from './leave'
import { PuckMatch } from './loop'
import { puckRatedShut } from './start-plan'

// A page match is recorded the way usePuckMatch does it (both seats' inputs, changed values only) and must replay to
// the same result and hash, whatever level limits the opponent's mallet played under.
async function playAndRecord(seed: number, level: Level, claimed: Level = level) {
  const m = new PuckMatch(seed, level)
  const human = createBot('striker', seed + 1)
  const rec = createMatchRecorder({ game: 'puck', matchId: `t-${seed}-${level}`, seed, humanSeat: 0, agent: { version: 'preview', level: claimed }, trainingAllowed: false, device: 'desktop', input: 'mouse' })
  while (!m.over) {
    const frame = m.s.frame
    const code = frame % 2 === 0 ? (() => { const t = human.act(observe(m.s, 0)); return unitToCell(t[0]) + GRID * unitToCell(t[1]) })() : NO_INPUT
    m.tick(code)
    rec.recordAction(frame, 0, code)
    rec.recordAction(frame, 1, m.inputs[1])
  }
  return rec.finish(puckCore, m.s)
}

describe('a Glasscut page match replays', () => {
  for (const level of ['easy', 'medium', 'hard', 'champion'] as const) {
    test(`at ${level}: the record reproduces the result and the final hash`, async () => {
      const out = await playAndRecord(11, level)
      expect(out.error).toBeUndefined()
      expect(out.ok).toBe(true)
      expect(replay(out.record).ok).toBe(true)
    })
  }

  test('a record that claims another level than the one played does not verify', async () => {
    const out = await playAndRecord(11, 'easy', 'champion')
    expect(out.ok).toBe(false)
  })
})

// The start body is what makes a Glasscut match rated: `puckSync: 1` says this page plays the opponent on the tick it decides (the server's check can
// then replay it bit for bit), and `practice` is only ever the player's own switch. A page that sent neither would be stored as Practice.
describe('a Glasscut start body', () => {
  async function startBody(game: 'puck' | 'penalty', practice = false): Promise<Record<string, unknown>> {
    const seen: Record<string, unknown>[] = []
    const api = {
      start: async (input: Record<string, unknown>) => { seen.push(input); return { matchId: 'm1', seed: 5, agentVersion: 'v1', humanSeat: 0 } as never },
      finish: async () => ({}) as never,
    }
    await beginSession(api as never, game, 'medium', undefined, undefined, undefined, undefined, practice)
    return seen[0]!
  }

  test('carries puckSync: 1 and no practice flag when the Practice switch is off', async () => {
    const body = await startBody('puck')
    expect(body.puckSync).toBe(1)
    expect(body.sides).toBe(1)
    expect('practice' in body).toBe(false)
  })

  test('carries practice: true only when the switch is on, and still says puckSync', async () => {
    const body = await startBody('puck', true)
    expect(body.practice).toBe(true)
    expect(body.puckSync).toBe(1)
  })

  test('another game never sends puckSync', async () => {
    expect('puckSync' in (await startBody('penalty'))).toBe(false)
  })
})

// Rollback is two edits in rated-path.ts ('puck' back in RATED_NOT_OPEN, RATED_REALTIME emptied). The page must follow without any edit of its own.
describe('Glasscut with the rated path closed (rollback)', () => {
  const list = RATED_NOT_OPEN as unknown as string[]
  async function withShut<T>(fn: () => Promise<T> | T): Promise<T> {
    list.push('puck')
    try { return await fn() } finally { list.pop() }
  }
  const api = () => ({ start: async () => ({ matchId: 'm1', seed: 5, agentVersion: 'v1', humanSeat: 0 }) as never, finish: async () => ({}) as never })

  test('puckRatedShut follows the list', async () => {
    expect(puckRatedShut()).toBe(false)
    expect(await withShut(() => puckRatedShut())).toBe(true)
  })

  test('a start is a practice session, so the page reads rated false and never resigns', async () => {
    const s = await withShut(() => beginSession(api() as never, 'puck', 'medium'))
    expect(s.practice).toBe(true)
    expect(s.rated && !s.offline && !s.practice).toBe(false)
  })

  test('the start body asks for practice', async () => {
    const seen: Record<string, unknown>[] = []
    await withShut(() => beginSession({ start: async (i: Record<string, unknown>) => { seen.push(i); return { matchId: 'm1', seed: 5, agentVersion: 'v1', humanSeat: 0 } as never }, finish: async () => ({}) as never } as never, 'puck', 'medium'))
    expect(seen[0]!.practice).toBe(true)
  })

  test('with the list as shipped, a start is rated', async () => {
    const s = await beginSession(api() as never, 'puck', 'medium')
    expect(s.practice).toBeUndefined()
  })
})

describe('leaving a rated Glasscut match resigns it once', () => {
  function fake(counted: boolean) {
    const calls: string[] = []
    return { calls, rec: { counted, reach: (t: number) => { calls.push(`reach ${t}`) }, resign: async (t?: number) => { calls.push(`resign ${t}`) } } }
  }

  test('a live rated match is reached at the current frame and resigned at it', async () => {
    const f = fake(true)
    expect(await resignRated(f.rec, true, false, 1234)).toBe(true)
    expect(f.calls).toEqual(['reach 1234', 'resign 1234'])
  })

  test('Practice, a finished match and a match with no live server row send nothing', async () => {
    for (const [rated, ended, counted] of [[false, false, true], [true, true, true], [true, false, false]] as const) {
      const f = fake(counted)
      expect(await resignRated(f.rec, rated, ended, 50)).toBe(false)
      expect(f.calls).toEqual([])
    }
  })
})

describe('the line after a rated match was given up', () => {
  test('says it counted as a loss and shows the rating move', () => {
    expect(leftRatedLine({ status: 'counted', elo: { before: 1200.4, after: 1184.6 } })).toBe('You left a rated match, so it counted as a loss. Your rating went from 1200 to 1185.')
    expect(leftRatedLine({ status: 'counted' })).toBe('You left a rated match, so it counted as a loss.')
  })
  test('says nothing when nothing was charged or nothing was resigned', () => {
    expect(leftRatedLine({ status: 'counted', unplayed: true })).toBeNull()
    expect(leftRatedLine({ status: 'counted', loggedWin: true })).toBeNull()
    expect(leftRatedLine({ status: 'none' })).toBeNull()
    expect(leftRatedLine({ status: 'uploading' })).toBeNull()
  })
})
