import type { Level } from '@duelwise/core/src/product'
import { RATED_NOT_OPEN } from '@duelwise/core/src/rated-path'
import { parsePolicy, type PuckPolicy } from '@duelwise/agents/src/puck/policy-js'
import { puckModelPath } from '@duelwise/agents/src/puck/brain'
import type { Session } from '../../lib/match-recorder'
import { openMatch } from '../../lib/open-match'

/** True while Glasscut has no rated path (rolled back: 'puck' is in RATED_NOT_OPEN). The page then offers Practice only and links no leaderboard; the server stores Practice either way. */
export function puckRatedShut(): boolean {
  return (RATED_NOT_OPEN as readonly string[]).includes('puck')
}

/** What the URL switches may do to one match. */
export interface Switches {
  autoplay: boolean
  ff: number
}

/**
 * A scripted hand and fast-forward are honoured only for a match that runs on a fixed ?seed. The page uses that seed for the first match only,
 * so a Rematch or Restart (no seed) is a normal match: a counted match never gets a scripted hand, whatever the URL says.
 */
export function switchesFor(params: Switches, fixedSeed: boolean, session: Pick<Session, 'rated' | 'offline' | 'practice'>): Switches {
  const counted = session.rated && !session.offline && !session.practice
  if (!fixedSeed || counted) return { autoplay: false, ff: 1 }
  return { autoplay: params.autoplay, ff: params.ff }
}

/** Fetches and parses the opponent's network file (Marlow, Vesper, Sable). Pip needs none. Throws when it cannot be had. */
export async function loadPolicy(level: Level, fetcher: (url: string) => Promise<Response> = (u) => fetch(u)): Promise<PuckPolicy | undefined> {
  if (level === 'easy') return undefined
  const path = puckModelPath(level)
  if (path === null) throw new Error('The opponent has no network file.')
  const res = await fetcher(`/${path}`)
  if (!res.ok) throw new Error(`The opponent could not load (${res.status}).`)
  return parsePolicy(new Uint8Array(await res.arrayBuffer()))
}

/**
 * Loads the opponent first and opens the server match second, so a failed load leaves no row behind that the abandon sweep would charge as a loss
 * (the turn games build their agent before begin for the same reason). Goes through openMatch, so a page that was left or restarted during the
 * load opens no row ('stale'), and one left during the row round trip gives the new row up at once.
 */
export async function openPuckMatch(
  begin: (level: Level, seed?: number) => Promise<Session>,
  level: Level,
  seed: number | undefined,
  load: () => Promise<PuckPolicy | undefined> = () => loadPolicy(level),
  isCurrent: () => boolean = () => true,
  giveUp?: (matchId: string) => void,
): Promise<{ session: Session; policy: PuckPolicy | undefined } | 'stale'> {
  const out = await openMatch({
    create: async () => ({ policy: await load(), dispose: () => {} }),
    begin: () => begin(level, seed),
    isCurrent,
    giveUp,
  })
  if (out.kind === 'stale') return 'stale'
  if (out.kind === 'agent-failed') throw out.error
  return { session: out.session, policy: out.agent.policy }
}
