import type { Level } from '@duelwise/core/src/product'

/** The Clubhouse words and places the landing needs (the picker's and the setup page's own are in floor.ts, so the landing does not load them). Copy is final (plan/design/copy.md); nothing here reads the network. */

export const LEVELS_ORDER: readonly Level[] = ['easy', 'medium', 'hard', 'champion']

/** "Beaten 11 times in 30 days", and "once" for a count of 1. Null when the count is not known yet. */
export function beatenPhrase(losses: number | null): string | null {
  if (losses === null) return null
  if (losses === 0) return 'Nobody has beaten me in 30 days'
  return `Beaten ${losses === 1 ? 'once' : `${losses} times`} in 30 days`
}

/** What each opponent says when you tap their name plate in the room. */
export function helloLine(level: Level, sableLosses: number | null): string {
  switch (level) {
    case 'easy':
      return "Hi, I'm Pip! I'm new here and I miss things. Catch one and I'll cheer."
    case 'medium':
      return "I'm Marlow. No rush. I spot the easy tricks, so try a clever one."
    case 'hard':
      return "I'm Vesper. I wait for one little slip. Try not to give me one."
    case 'champion': {
      const b = beatenPhrase(sableLosses)
      if (b === null) return "I'm Sable, the house champion. Ready when you are."
      if (sableLosses === 0) return `I'm Sable, the house champion. ${b}. Can you be the first?`
      return `I'm Sable, the house champion. ${b}. Can you make it ${sableLosses! + 1}?`
    }
  }
}

/** Left to right in the room picture. */
export const ROOM_ORDER: readonly Level[] = ['medium', 'easy', 'hard', 'champion']

/** Name plate spots in percent of the picture: portrait room (phone) and wide room (900 px and up). */
export const SPOT_PORTRAIT: ReadonlyArray<readonly [number, number]> = [
  [17.95, 67.4],
  [40.0, 67.05],
  [64.1, 67.4],
  [82.6, 67.8],
]
export const SPOT_WIDE: ReadonlyArray<readonly [number, number]> = [
  [23.6, 80.5],
  [41.8, 79.5],
  [64, 80],
  [77.4, 81],
]

const BASE = '/assets/clubhouse'
export interface Pic { src: string; srcSet: string }
/** One picture with its two sizes (1x and 2x files). `w1` is the 1x width in pixels. */
export function pic(name: string, w1: number): Pic {
  return { src: `${BASE}/${name}-2x.webp`, srcSet: `${BASE}/${name}-1x.webp ${w1}w, ${BASE}/${name}-2x.webp ${w1 * 2}w` }
}
export const ROOM_PORTRAIT = pic('club34', 448)
export const ROOM_WIDE = pic('club169', 688)
export const FLOOR = pic('floor916', 384)
/** The same rug turned on its side, for the wide floor (1100 px and up). */
export const FLOOR_WIDE = pic('floor169', 688)
export const DOOR_PORTRAIT = pic('door34', 448)
export const DOOR_WIDE = pic('door43', 600)

/** The one house score, from the opponents' 30-day records: what the agents won, what people won, and how many matches that is. */
export function houseScore(records: ReadonlyArray<{ wins: number; losses: number; draws?: number }>): { agents: number; humans: number; matches: number } {
  const agents = records.reduce((s, r) => s + r.wins, 0)
  const humans = records.reduce((s, r) => s + r.losses, 0)
  // Matches played: draws count here so a window of only draws is not an opening week, but never in the win totals.
  return { agents, humans, matches: agents + humans + records.reduce((s, r) => s + (r.draws ?? 0), 0) }
}

/** The one wording for an opponent's count of losses to people. */
export function beatenLabel(losses: number): string {
  if (losses === 0) return 'Not beaten yet'
  return losses === 1 ? 'Beaten once' : `Beaten ${losses.toLocaleString('en-US')} times`
}

/** What the chalkboard shows: Offline with no connection, Scores unavailable when the read failed, Opening week while no match is counted, else the two tallies. */
export function chalkState(board: { matches: number }, offline: boolean, unavailable = false): 'offline' | 'unavailable' | 'opening' | 'counts' {
  if (offline) return 'offline'
  if (unavailable) return 'unavailable'
  return board.matches > 0 ? 'counts' : 'opening'
}
