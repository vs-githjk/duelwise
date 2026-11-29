import type { Level } from '@duelwise/core/src/product'
import { parsePolicy, type PuckPolicy } from '@duelwise/agents/src/puck/policy-js'
import { puckModelPath } from '@duelwise/agents/src/puck/brain'
import type { Session } from '../../lib/match-recorder'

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
 * (the turn games build their agent before begin for the same reason).
 */
export async function openPuckMatch(
  begin: (level: Level, seed?: number) => Promise<Session>,
  level: Level,
  seed: number | undefined,
  load: () => Promise<PuckPolicy | undefined> = () => loadPolicy(level),
): Promise<{ session: Session; policy: PuckPolicy | undefined }> {
  const policy = await load()
  const session = await begin(level, seed)
  return { session, policy }
}
