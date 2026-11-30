import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import type { CardData, DashboardData } from '../server/landing-fns'
import { looksOffline } from '../components/ErrorBoundary'
import { baseNote } from './tile-copy'

/** How long /play waits for the dashboard before it shows the game list without it. */
export const DASHBOARD_TIMEOUT_MS = 3500

/** The game list with no database facts: a card per game, an empty board, no personal record. `measuredOf` says how many levels of a game have a measured strength (the bundled registry knows; the default is none). */
export function offlineDashboard(measuredOf: (game: GameId) => number = () => 0): DashboardData {
  const cards: CardData[] = (Object.keys(PRODUCT.games) as GameId[]).map((game) => {
    return {
      game,
      version: null,
      measured: measuredOf(game),
      promotedAt: null,
      parent: null,
      championPublished: false,
      note: baseNote(game),
      learnsFromHumans: false,
    }
  })
  return { cards, board: { matches: 0, humanWins: 0, perGame: [], latest: [] }, records: [], learning: { headline: '', body: '' }, mine: null }
}

/**
 * Loads the dashboard, but never makes the player wait on a weak link: after `ms`, or when the failure is the connection,
 * the game list comes back without the dashboard and `offline` is true. A real server error still throws.
 */
export async function loadDashboard(
  fetchDash: () => Promise<DashboardData>,
  ms: number = DASHBOARD_TIMEOUT_MS,
  nav?: { onLine?: boolean },
  measuredOf?: (game: GameId) => number,
): Promise<{ dash: DashboardData; offline: boolean }> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = Symbol('timeout')
  try {
    const got = await Promise.race([
      fetchDash(),
      new Promise<typeof timedOut>((resolve) => { timer = setTimeout(() => resolve(timedOut), ms) }),
    ])
    if (got === timedOut) return { dash: offlineDashboard(measuredOf), offline: true }
    return { dash: got, offline: false }
  } catch (e) {
    if (looksOffline(e, nav)) return { dash: offlineDashboard(measuredOf), offline: true }
    throw e
  } finally {
    clearTimeout(timer)
  }
}
