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
  return { cards, board: { matches: 0, humanWins: 0, aiWins: 0, perGame: [], latest: [] }, records: [], scoresOk: false, learning: { headline: '', body: '' }, closing: '', mine: null }
}

export interface LoadedDashboard {
  dash: DashboardData
  offline: boolean
  /** True when the dashboard timed out on a link the browser calls online: slow, not offline. */
  slow: boolean
  /** On a timeout: the dashboard when it does arrive (null when it fails), so the page can swap it in. */
  late?: Promise<DashboardData | null>
}

/** The line above the game list when the dashboard is missing: Offline, or Slow connection when the browser says it is online. Null when there is nothing to say. */
export function dashboardNote(r: { offline: boolean; slow: boolean }): string | null {
  if (!r.offline) return null
  return r.slow ? 'Slow connection. Practice still works.' : "You're offline. Practice games still work."
}

/**
 * Loads the dashboard, but never makes the player wait on a weak link: after `ms`, or when the failure is the connection,
 * the game list comes back without the dashboard and `offline` is true. A timeout on an online link is `slow`, and `late`
 * carries the answer when it lands. A real server error still throws.
 */
export async function loadDashboard(
  fetchDash: () => Promise<DashboardData>,
  ms: number = DASHBOARD_TIMEOUT_MS,
  nav?: { onLine?: boolean },
  measuredOf?: (game: GameId) => number,
): Promise<LoadedDashboard> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = Symbol('timeout')
  try {
    const started = fetchDash()
    // Never an unhandled rejection: a late failure just leaves the game list as it was.
    const late = started.then((d): DashboardData | null => d, (): DashboardData | null => null)
    const got = await Promise.race([
      started,
      new Promise<typeof timedOut>((resolve) => { timer = setTimeout(() => resolve(timedOut), ms) }),
    ])
    if (got === timedOut) {
      const onLine = nav?.onLine ?? (typeof navigator === 'undefined' ? true : navigator.onLine)
      return { dash: offlineDashboard(measuredOf), offline: true, slow: onLine, late }
    }
    return { dash: got, offline: false, slow: false }
  } catch (e) {
    if (looksOffline(e, nav)) return { dash: offlineDashboard(measuredOf), offline: true, slow: false }
    throw e
  } finally {
    clearTimeout(timer)
  }
}
