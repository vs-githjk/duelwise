import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { PGlite } from '@electric-sql/pglite'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { eq, sql } from 'drizzle-orm'
import { encodeRecord, type MatchRecordV1 } from '@duelwise/core/src/match-record'
import { replay } from '@duelwise/core/src/replay'
import type { Level } from '@duelwise/core/src/product'
import { migrateDb } from '../db/migrate'
import * as schema from '../db/schema'
import { checkAgentMoves } from './agent-check'
import { finishMatchHandler, startMatchHandler, type FinishOptions } from './match-handlers'
import { loadFromPublic, playRecord } from './puck-check-play'

// A Glasscut page match, started on the server as Practice, is finished with the record the page makes (both seats' inputs) and the
// server's own replay accepts it under the opponent's level limits and the server's own copy of the opponent plays it again (the
// check, puck-check.ts). It moves no rating. A match finished faster than the clock allows is not counted.

type Db = PgliteDatabase<typeof schema>
let client: PGlite
let db: Db
beforeAll(async () => {
  client = new PGlite()
  db = drizzle(client, { schema })
  await migrateDb(db)
})
afterAll(() => client.close())
beforeEach(async () => {
  await db.execute(sql`truncate table match, guest, rating, profile, "user" cascade`)
  await db.insert(schema.user).values({ id: 'u-1', name: 'u-1', email: 'u-1@example.test' })
})
const USER = { userId: 'u-1' }
/** What a cached old page makes: the worker's answer applied a tick late, so every seat 1 code lands one tick after the synchronous opponent plays it. The result and hash are the core's own for those inputs, so the record replays. */
function lateOpponent(r: MatchRecordV1): MatchRecordV1 {
  const shifted = { ...r, actions: r.actions.map((a) => (a[1] === 1 ? ([a[0] + 1, a[1], a[2]] as typeof a) : a)).sort((x, y) => x[0] - y[0]) }
  let out = replay(shifted)
  const cut = /first at tick (\d+)/.exec(out.error ?? '')
  const kept = cut ? { ...shifted, actions: shifted.actions.filter((x) => x[0] < Number(cut[1])) } : shifted
  out = cut ? replay(kept) : out
  return { ...kept, result: out.result ?? r.result, finalHash: out.finalHash || r.finalHash }
}
/** The real server check, the real opponent bytes from the repo, and a clock that says the match took as long as it should. */
const CHECKED: FinishOptions = { verifyAgent: (rec) => checkAgentMoves(rec, { makeAgent: async () => { throw new Error('no turn agent for a real-time game') }, puck: { loadModel: loadFromPublic } }), now: () => Date.now() + 3_600_000 }

describe('finishing a Glasscut match', () => {
  for (const level of ['easy', 'champion'] as const) {
    test(`${level}: a Practice record verifies, is stored, and changes no rating`, async () => {
      const start = await startMatchHandler(db, { sides: 1, game: 'puck', level, practice: true, puckSync: 1 }, USER, { seed: () => 17, side: () => 0 as const })
      expect(start.status).toBe(200)
      const { matchId, seed } = start.body as { matchId: string; seed: number }
      const rec = (await playRecord(level, seed, undefined, 'v1', matchId)).record
      const r = await finishMatchHandler(db, encodeRecord(rec), USER, CHECKED)
      expect(r.body).toMatchObject({ valid: true })
      expect((r.body as { elo?: unknown }).elo).toBeUndefined()
      const row = (await db.select().from(schema.match).where(eq(schema.match.id, matchId)))[0]!
      expect(row).toMatchObject({ status: 'finished', recordValid: true })
      expect((await db.select().from(schema.rating)).length).toBe(0)
    })
  }

  test('a match finished faster than real time is not counted, and moves nothing', async () => {
    const start = await startMatchHandler(db, { sides: 1, game: 'puck', level: 'medium', practice: true, puckSync: 1 }, USER, { seed: () => 17, side: () => 0 as const })
    const { matchId, seed } = start.body as { matchId: string; seed: number }
    const { record, ticks } = await playRecord('medium', seed, undefined, 'v1', matchId)
    expect(ticks).toBeGreaterThan(600)
    const r = await finishMatchHandler(db, encodeRecord(record), USER, { ...CHECKED, now: () => Date.now() + 1000 })
    expect(r.body).toMatchObject({ valid: false, reason: expect.stringContaining('faster than it can be played in real time') })
    const row = (await db.select().from(schema.match).where(eq(schema.match.id, matchId)))[0]!
    expect(row).toMatchObject({ status: 'finished', recordValid: false })
    expect((await db.select().from(schema.rating)).length).toBe(0)
  }, 60_000)

  test('a match whose clock time is 90 percent of its length is counted (the bound is a floor, not an exact match)', async () => {
    const start = await startMatchHandler(db, { sides: 1, game: 'puck', level: 'easy', practice: true, puckSync: 1 }, USER, { seed: () => 17, side: () => 0 as const })
    const { matchId, seed } = start.body as { matchId: string; seed: number }
    const { record, ticks } = await playRecord('easy', seed, undefined, 'v1', matchId)
    const r = await finishMatchHandler(db, encodeRecord(record), USER, { ...CHECKED, now: () => Date.now() + (ticks / 60) * 1000 * 0.95 })
    expect(r.body).toMatchObject({ valid: true })
  }, 60_000)

  test('a record the opponent did not play is refused as forged by the real check', async () => {
    const start = await startMatchHandler(db, { sides: 1, game: 'puck', level: 'champion', practice: true, puckSync: 1 }, USER, { seed: () => 17, side: () => 0 as const })
    const { matchId, seed } = start.body as { matchId: string; seed: number }
    const { record } = await playRecord('champion', seed, undefined, 'v1', matchId)
    const bad = { ...record, actions: record.actions.map((a) => (a[1] === 1 && a[0] === record.actions.find((x) => x[1] === 1 && x[2] !== 1024 * 1024)![0] ? ([a[0], a[1], (a[2] + 9) % (1024 * 1024)] as typeof a) : a)) }
    const r = await finishMatchHandler(db, encodeRecord(bad), USER, CHECKED)
    expect(r.body).toMatchObject({ valid: false })
  }, 60_000)

  test('a start without puckSync (a cached old page) is stored as Practice, and its finish says so', async () => {
    const start = await startMatchHandler(db, { sides: 1, game: 'puck', level: 'easy' }, USER, { seed: () => 17, side: () => 0 as const })
    const { matchId, seed } = start.body as { matchId: string; seed: number }
    const { record } = await playRecord('easy', seed, undefined, 'v1', matchId)
    const r = await finishMatchHandler(db, encodeRecord(record), USER, CHECKED)
    expect(r.body).toMatchObject({ valid: true, unranked: true, practice: true })
  }, 60_000)

  test('an old page plays the opponent a tick late: without puckSync that record is still valid Practice, and the server check is not run on it', async () => {
    const start = await startMatchHandler(db, { sides: 1, game: 'puck', level: 'champion' }, USER, { seed: () => 17, side: () => 0 as const })
    const { matchId, seed } = start.body as { matchId: string; seed: number }
    const { record } = await playRecord('champion', seed, undefined, 'v1', matchId)
    const late = lateOpponent(record)
    expect(replay(late).ok).toBe(true)
    // The same record is forged to the check, so only the missing marker keeps it out of it.
    expect((await checkAgentMoves(late, { makeAgent: async () => { throw new Error('no turn agent') }, puck: { loadModel: loadFromPublic } })).kind).toBe('forged')
    const r = await finishMatchHandler(db, encodeRecord(late), USER, CHECKED)
    expect(r.body).toMatchObject({ valid: true, unranked: true, practice: true })
    const row = (await db.select().from(schema.match).where(eq(schema.match.id, matchId)))[0]!
    expect(row).toMatchObject({ status: 'finished', recordValid: true })
    expect((await db.select().from(schema.rating)).length).toBe(0)
  }, 60_000)

  test('the same late record on a start with puckSync is refused (the check runs)', async () => {
    const start = await startMatchHandler(db, { sides: 1, game: 'puck', level: 'champion', practice: true, puckSync: 1 }, USER, { seed: () => 17, side: () => 0 as const })
    const { matchId, seed } = start.body as { matchId: string; seed: number }
    const { record } = await playRecord('champion', seed, undefined, 'v1', matchId)
    const r = await finishMatchHandler(db, encodeRecord(lateOpponent(record)), USER, CHECKED)
    expect(r.body).toMatchObject({ valid: false })
  }, 60_000)

  test('a record with another seed than the one the server issued is refused', async () => {
    const start = await startMatchHandler(db, { sides: 1, game: 'puck', level: 'easy', practice: true, puckSync: 1 }, USER, { seed: () => 17, side: () => 0 as const })
    const { matchId, seed } = start.body as { matchId: string; seed: number }
    const { record } = await playRecord('easy', seed + 1, undefined, 'v1', matchId)
    const r = await finishMatchHandler(db, encodeRecord(record), USER, CHECKED)
    expect(r.body).toMatchObject({ valid: false, reason: expect.stringContaining('seed does not match') })
  }, 60_000)
})
