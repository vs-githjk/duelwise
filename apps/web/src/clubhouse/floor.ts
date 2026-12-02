import type { GameId, Level } from '@duelwise/core/src/product'
import { LEVELS_ORDER, beatenPhrase, pic, type Pic } from './data'

/** The picker's and the setup page's words and places: what each table is called, who sits where, how the floor is laid out. Kept out of data.ts so the landing does not load them. */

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

/** Where the table top sits in each seat picture (percent of the picture, from the bottom). */
export const TABLE_BOTTOM: Record<Level, number> = { easy: 17, medium: 17, hard: 24, champion: 17 }

export const SEAT_PIC: Record<Level, string> = { easy: 'seat-pip', medium: 'seat-marlow', hard: 'seat-vesper', champion: 'seat-sable' }

export const SEATS: Record<Level, Pic> = {
  easy: pic('seat-pip', 688),
  medium: pic('seat-marlow', 688),
  hard: pic('seat-vesper', 688),
  champion: pic('seat-sable', 688),
}

/** Every table in one list, the strongest waiting opponent first; inside a level the given order stays. */
export function seatOrder<T extends { level: Level }>(entries: readonly T[]): T[] {
  const rank = (l: Level) => LEVELS_ORDER.length - LEVELS_ORDER.indexOf(l)
  return entries.map((e, i) => ({ e, i })).sort((a, b) => rank(a.e.level) - rank(b.e.level) || a.i - b.i).map((x) => x.e)
}

/** Columns for a floor of `count` tables at most `max` wide, with balanced rows: 9 at 5 is 5 + 4, 8 is 4 + 4, 7 is 4 + 3. */
export function floorCols(count: number, max: number): number {
  if (count <= 0) return 1
  return Math.ceil(count / Math.ceil(count / max))
}

