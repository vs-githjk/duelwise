import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { PGlite } from '@electric-sql/pglite'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { and, eq, sql } from 'drizzle-orm'
import { encodeRecord } from '@duelwise/core/src/match-record'
import { RATED_NOT_OPEN, RATED_REALTIME, NO_OFFLINE_TICKETS } from '@duelwise/core/src/rated-path'
import type { Level } from '@duelwise/core/src/product'
import { migrateDb } from '../db/migrate'
import * as schema from '../db/schema'
import { abandonStale } from './abandon'
import { checkAgentMoves } from './agent-check'
import { getLeaderboard, getUserRating, ranksPlayers } from './leaderboard'
import { getPath } from './path'
import { finishMatchHandler, startMatchHandler, type FinishOptions } from './match-handlers'
import { issueTicketsHandler } from './ticket-issue'
import { loadFromPublic, playRecord } from './puck-check-play'

// Glasscut (id puck) has a rated path: a start from a page that plays the synchronous opponent (puckSync: 1) is Rated with a server seed, the server
// re-runs the opponent (puck-check.ts), a verified match moves the rating and clears the path stop, and the leaderboard shows the player after 5 matches.
// Tinderbox (fighter) and Coldstore (arena) stay unranked. A start without puckSync (a cached old page) is Practice.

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
const startOpts = (seed: number) => ({ seed: () => seed, agentVersion: () => 'v1', side: () => 0 as const })
const CHECKED: FinishOptions = { verifyAgent: (rec) => checkAgentMoves(rec, { makeAgent: async () => { throw new Error('no turn agent for a real-time game') }, puck: { loadModel: loadFromPublic } }), now: () => Date.now() + 3_600_000 }
const ratingOf = async () => (await db.select().from(schema.rating).where(and(eq(schema.rating.userId, 'u-1'), eq(schema.rating.game, 'puck'))))[0]
const rowOf = async (id: string) => (await db.select().from(schema.match).where(eq(schema.match.id, id)))[0]!

async function begin(level: Level, seed: number, extra: Record<string, unknown> = { puckSync: 1 }) {
  const r = await startMatchHandler(db, { sides: 1, game: 'puck', level, ...extra }, USER, startOpts(seed))
  expect(r.status).toBe(200)
  return r.body as { matchId: string; seed: number }
}

/** Plays a whole rated match and uploads it; returns the finish reply and the played record. */
async function playAndFinish(level: Level, seed: number) {
  const m = await begin(level, seed)
  const { record } = await playRecord(level, m.seed, undefined, 'v1', m.matchId)
  const r = await finishMatchHandler(db, encodeRecord(record), USER, CHECKED)
  return { m, record, r }
}

describe('Glasscut is rated', () => {
  test('the rated path is open for puck only, with no offline tickets', () => {
    expect([...RATED_NOT_OPEN]).not.toContain('puck')
    expect([...RATED_REALTIME]).toEqual(['puck'])
    expect([...NO_OFFLINE_TICKETS]).toContain('puck')
    expect(ranksPlayers('puck')).toBe(true)
    expect(ranksPlayers('fighter')).toBe(false)
    expect(ranksPlayers('arena')).toBe(false)
  })

  test('a rated start with puckSync is stored as Rated, with the server seed', async () => {
    const m = await begin('easy', 4242)
    expect(m.seed).toBe(4242)
    const row = await rowOf(m.matchId)
    expect(row.filterFlags).toMatchObject({ puckSync: 1 })
    expect((row.filterFlags as Record<string, unknown>).practice).toBeUndefined()
  })

  test('a start without puckSync (a cached old page), or one that asks for Practice, is stored as Practice and its finish is unranked', async () => {
    for (const extra of [{}, { practice: true, puckSync: 1 }]) {
      const m = await begin('easy', 17, extra)
      expect((await rowOf(m.matchId)).filterFlags).toMatchObject({ practice: true })
    }
    const m = await begin('easy', 17, {})
    const { record } = await playRecord('easy', m.seed, undefined, 'v1', m.matchId)
    const r = await finishMatchHandler(db, encodeRecord(record), USER, CHECKED)
    expect(r.body).toMatchObject({ valid: true, unranked: true, practice: true })
    expect(await ratingOf()).toBeUndefined()
  }, 60_000)

  test('a verified match moves the rating once, and a resend is a 409 that moves nothing', async () => {
    const { m, record, r } = await playAndFinish('easy', 101)
    expect(r.body).toMatchObject({ valid: true, elo: { before: 1000 }, provisional: true })
    expect((r.body as { unranked?: boolean }).unranked).toBeUndefined()
    const after = await ratingOf()
    expect(after).toMatchObject({ games: 1 })
    const again = await finishMatchHandler(db, encodeRecord(record), USER, CHECKED)
    expect(again.status).toBe(409)
    expect(await ratingOf()).toMatchObject({ games: 1, elo: after!.elo })
    expect((await rowOf(m.matchId)).status).toBe('finished')
  }, 60_000)

  test('a win clears its path stop and a loss clears nothing', async () => {
    const won = new Set<Level>()
    const lost = new Set<Level>()
    for (const level of ['easy', 'medium', 'hard', 'champion'] as const) {
      for (let seed = 1; seed <= 12 && !won.has(level); seed++) {
        const { record, r } = await playAndFinish(level, 7000 + seed)
        expect(r.body).toMatchObject({ valid: true })
        const humanWon = record.result.winner === record.humanSeat
        if (humanWon) won.add(level)
        else lost.add(level)
        const path = await getPath(db, USER, 'puck')
        // A stop is clear exactly when some finished match at that level was won.
        expect(path[level]).toBe(humanWon || won.has(level))
        if (!won.has(level)) expect(path[level]).toBe(false)
      }
    }
    const path = await getPath(db, USER, 'puck')
    for (const level of won) expect(path[level]).toBe(true)
    for (const level of ['easy', 'medium', 'hard', 'champion'] as const) if (!won.has(level)) expect(path[level]).toBe(false)
    // The scripted person beats Pip: the first stop opens the way to Marlow.
    expect(won.has('easy')).toBe(true)
  }, 600_000)

  test('after 5 rated matches the player is on the Glasscut leaderboard, and not before', async () => {
    for (let i = 0; i < 4; i++) await playAndFinish('easy', 300 + i)
    expect(await getLeaderboard(db, 'puck')).toEqual([])
    await playAndFinish('easy', 304)
    const rows = await getLeaderboard(db, 'puck')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ rank: 1, name: 'u-1', games: 5 })
  }, 300_000)

  test('an abandoned rated match is charged a loss once, however many sweeps run', async () => {
    const m = await begin('easy', 55)
    const later = new Date(Date.now() + 5 * 60 * 60 * 1000)
    expect(await abandonStale(db, later)).toBe(1)
    expect(await abandonStale(db, later)).toBe(0)
    const r = await ratingOf()
    expect(r).toMatchObject({ games: 1 })
    expect(r!.elo).toBeLessThan(1000)
    expect((await rowOf(m.matchId)).status).toBe('abandoned')
  })

  test('offline tickets for Glasscut are refused', async () => {
    const r = await issueTicketsHandler(db, { sides: 1, game: 'puck', level: 'easy', count: 2 }, USER, startOpts(1))
    expect(r.status).toBe(400)
  })

  test('Tinderbox and Coldstore stay unranked: no rating, an empty board, unranked on finish', async () => {
    for (const game of ['fighter', 'arena'] as const) {
      expect(ranksPlayers(game)).toBe(false)
      expect(await getLeaderboard(db, game)).toEqual([])
    }
    expect(await getUserRating(db, 'u-1', 'fighter')).toBeNull()
    expect(await getUserRating(db, 'u-1', 'arena')).toBeNull()
  })

  test('a record with no server start (friend or same-device Glasscut never starts one) writes no rating row', async () => {
    const { record } = await playRecord('easy', 5150, undefined, 'v1', 'never-started')
    const r = await finishMatchHandler(db, encodeRecord(record), USER, CHECKED)
    expect(r.status).toBeGreaterThanOrEqual(400)
    expect(await db.select().from(schema.rating)).toEqual([])
  }, 60_000)
})
