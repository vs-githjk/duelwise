import { createServerFn } from '@tanstack/react-start'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { getSessionUser } from './caller'
import { getServerDb } from './server-db'
import { getMyRecord, type Board, type MyRecord } from './landing'
import { databaseParts } from './landing-data'
import type { OpponentRecord } from './board'
import { learningStrip, tileNote, type LearningFacts } from '../lib/tile-copy'

export interface CardData {
  game: GameId
  /** Champion version from the registry, null when the game has no registry file. */
  version: string | null
  /** Levels with a measured block, out of four. */
  measured: number
  /** When the champion was promoted, null when it has not been. */
  promotedAt: string | null
  /** The version the champion replaced, null for a first version. */
  parent: string | null
  /** True only when the registry's Champion level is published (measured). */
  championPublished: boolean
  /** The tile's one line, from the game and its registry. */
  note: string
  /** The registry's honesty switch: this game's agent trains on human matches. */
  learnsFromHumans: boolean
}

export interface LandingData {
  cards: CardData[]
  board: Board
  /** Each opponent's wins and losses against people, last 30 days, all games. */
  records: OpponentRecord[]
  /** False when the opponent records could not be read: the chalkboard says Scores unavailable instead of Opening week. */
  scoresOk: boolean
  /** The landing strip's third stat. */
  learning: { headline: string; body: string }
  /** The closing line of How the AI learns, from the registries. */
  closing: string
}

// The registries are loaded inside the handlers, not at the top of this file: the browser imports this file for the server-function stubs, and a static
// import of stats-fns would put every registry file into the entry chunk of every page.
async function registryTools() {
  const [{ gameRecordsTrainable, registryFor }, { summariseRegistry }, { howItLearnsClosing }] = await Promise.all([import('./stats-fns'), import('./stats'), import('../lib/honest-copy')])
  return { gameRecordsTrainable, registryFor, summariseRegistry, howItLearnsClosing }
}
type Tools = Awaited<ReturnType<typeof registryTools>>

function cards(t: Tools): CardData[] {
  const { registryFor, summariseRegistry, gameRecordsTrainable } = t
  return (Object.keys(PRODUCT.games) as GameId[]).map((game) => {
    const s = summariseRegistry(registryFor(game))
    const champion = s.history.find((h) => h.version === s.version)
    return { game, version: s.version, measured: s.publishedCount, promotedAt: s.promotedAt ?? null, parent: champion?.parent ?? null, championPublished: s.levels.some((l) => l.level === 'champion' && l.state === 'measured'), note: tileNote(game, s), learnsFromHumans: gameRecordsTrainable(game) }
  })
}

function closingLine(t: Tools): string {
  const { registryFor, howItLearnsClosing } = t
  return howItLearnsClosing(Object.fromEntries((Object.keys(PRODUCT.games) as GameId[]).map((g) => [g, registryFor(g)])) as Parameters<typeof howItLearnsClosing>[0])
}

function learning(t: Tools, cs: CardData[]): { headline: string; body: string } {
  const { registryFor, summariseRegistry } = t
  const facts: LearningFacts[] = cs.map((c) => {
    const s = summariseRegistry(registryFor(c.game))
    const row = s.history.find((h) => h.version === s.version)
    return { game: c.game, learnsFromHumans: c.learnsFromHumans, version: s.version, promotedAt: s.promotedAt, parent: row?.parent ?? null, humanMatchesUsed: row?.humanMatchesUsed ?? 0 }
  })
  return learningStrip(facts)
}

/** Everything the landing and the dashboard show: registry facts and the database's 7-day board. */
export const getLandingData = createServerFn({ method: 'GET' }).handler(async (): Promise<LandingData> => {
  const t = await registryTools()
  const cs = cards(t)
  return { cards: cs, ...(await databaseParts(getServerDb)), learning: learning(t, cs), closing: closingLine(t) }
})

export interface DashboardData extends LandingData {
  /** Null for guests. */
  mine: MyRecord | null
}

export const getDashboardData = createServerFn({ method: 'GET' }).handler(async (): Promise<DashboardData> => {
  const t = await registryTools()
  const cs = cards(t)
  const parts = await databaseParts(getServerDb)
  let mine: MyRecord | null = null
  try {
    const user = await getSessionUser()
    if (user) mine = await getMyRecord((await getServerDb()).db, user.id, 5, new Date(), (g) => t.gameRecordsTrainable(g))
  } catch (e) {
    console.error('dashboard record unavailable', e)
  }
  return { cards: cs, ...parts, learning: learning(t, cs), closing: closingLine(t), mine }
})

/** The opponents' wins and losses against people over the window (the same cached numbers the fight card shows), for the line after a loss. */
export const getOpponentRecordsView = createServerFn({ method: 'GET' }).handler(async (): Promise<OpponentRecord[]> => {
  return (await databaseParts(getServerDb)).records
})
