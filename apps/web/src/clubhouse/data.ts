import type { GameId, Level } from '@duelwise/core/src/product'

/** The Clubhouse words and places. Copy is final (plan/design/copy.md); nothing here reads the network. */

export const LEVELS_ORDER: readonly Level[] = ['easy', 'medium', 'hard', 'champion']

/** A plain subtitle for each game, under its name on the picker. */
export const KIND: Record<GameId, string> = {
  chess: 'Trap the king',
  four: 'Drop the discs',
  holdem: 'Play-chip poker',
  word: 'Letter guessing',
  fighter: 'Fighting game',
  arena: 'Shooter',
  fleet: 'Sea battle',
  slack: 'Flip the discs',
  penalty: 'Football penalties',
  puck: 'Air hockey',
}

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

/** What the opponent says across the table on the setup page. */
export function sayLine(level: Level, sableLosses: number | null): string {
  switch (level) {
    case 'easy':
      return 'New here. Go easy on me!'
    case 'medium':
      return 'No rush. Your move.'
    case 'hard':
      return "I'm patient. Are you?"
    case 'champion': {
      const b = beatenPhrase(sableLosses)
      return b === null ? 'Ready when you are.' : `${b}. Your turn?`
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

/** Where the table top sits in each seat picture (percent of the picture, from the bottom). */
export const TABLE_BOTTOM: Record<Level, number> = { easy: 17, medium: 17, hard: 24, champion: 17 }

export const SEAT_PIC: Record<Level, string> = { easy: 'seat-pip', medium: 'seat-marlow', hard: 'seat-vesper', champion: 'seat-sable' }

const BASE = '/assets/clubhouse'
export interface Pic { src: string; srcSet: string }
/** One picture with its two sizes (1x and 2x files). `w1` is the 1x width in pixels. */
export function pic(name: string, w1: number): Pic {
  return { src: `${BASE}/${name}-2x.webp`, srcSet: `${BASE}/${name}-1x.webp ${w1}w, ${BASE}/${name}-2x.webp ${w1 * 2}w` }
}
export const ROOM_PORTRAIT = pic('club34', 448)
export const ROOM_WIDE = pic('club169', 688)
export const FLOOR = pic('floor916', 384)
export const SEATS: Record<Level, Pic> = {
  easy: pic('seat-pip', 688),
  medium: pic('seat-marlow', 688),
  hard: pic('seat-vesper', 688),
  champion: pic('seat-sable', 688),
}
export const DOOR_PORTRAIT = pic('door34', 448)
export const DOOR_WIDE = pic('door43', 600)

/** The opponent each game table shows: the one the player faces next, else the first published level. */
export interface Waiting { level: Level; games: GameId[] }
export function groupWaiting(entries: ReadonlyArray<{ game: GameId; level: Level }>): Waiting[] {
  return ([...LEVELS_ORDER].reverse())
    .map((level) => ({ level, games: entries.filter((e) => e.level === level).map((e) => e.game) }))
    .filter((g) => g.games.length > 0)
}

/** What the chalkboard shows: Offline when the dashboard is missing, Opening week while no match is counted (a week of only draws still has counts), else the two tallies. */
export function chalkState(board: { matches: number }, offline: boolean): 'offline' | 'opening' | 'counts' {
  if (offline) return 'offline'
  return board.matches > 0 ? 'counts' : 'opening'
}
