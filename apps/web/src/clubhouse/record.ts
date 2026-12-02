import { PRODUCT, type GameId, type Level } from '@duelwise/core/src/product'
import type { MyGameStats, MyRecord } from '../server/landing'
import { personaFor } from '../personas'
import { LEVELS_ORDER } from './data'

/** One medal per opponent per game: won, the next one to win, not yet, or in training (no measured strength, so nothing to win yet). */
export type MedalState = 'won' | 'next' | 'open' | 'shut'

/** The four medals of one game, Pip to Sable. `published` holds the levels with a measured strength. */
export function medalStates(beaten: readonly Level[], published: ReadonlySet<Level>): MedalState[] {
  const next = LEVELS_ORDER.find((l) => published.has(l) && !beaten.includes(l))
  return LEVELS_ORDER.map((l) => (!published.has(l) ? 'shut' : beaten.includes(l) ? 'won' : l === next ? 'next' : 'open'))
}

/** The stops this browser has cleared, in level order. */
export function pathBeaten(path: Readonly<Record<Level, boolean>>): Level[] {
  return LEVELS_ORDER.filter((l) => path[l])
}

export function medalCount(beaten: ReadonlyArray<readonly Level[]>): number {
  return beaten.reduce((n, b) => n + b.length, 0)
}

/** Which record the wall shows. */
export type RecordKind = 'member' | 'guest' | 'new'
export function recordKind(signedIn: boolean, medals: number): RecordKind {
  return signedIn ? 'member' : medals > 0 ? 'guest' : 'new'
}

/** The quiet line beside a guest's medals. A new guest is told about Pip once, in the title line, so the rows stay clean. */
export function guestLine(medals: readonly MedalState[], kind: RecordKind): string {
  if (medals.every((m) => m === 'shut')) return 'In training'
  const next = medals.indexOf('next')
  if (next === -1) return medals.every((m) => m === 'won') ? 'All four beaten' : 'All open levels beaten'
  if (kind === 'new') return ''
  return `Next: ${personaFor(LEVELS_ORDER[next]!).name}`
}

/** The strongest opponent the player has beaten, in the first game that has it. */
export function bestBeat(perGame: ReadonlyArray<Pick<MyGameStats, 'game' | 'best'>>): { game: GameId; level: Level } | null {
  let top: { game: GameId; level: Level } | null = null
  for (const g of perGame) {
    if (g.best && (!top || LEVELS_ORDER.indexOf(g.best) > LEVELS_ORDER.indexOf(top.level))) top = { game: g.game, level: g.best }
  }
  return top
}

export interface MemberSummary {
  medals: number
  matches: number
  /** "best: beat Vesper at Four in a Row", or null before the first win. */
  best: string | null
  /** Set when the totals cover only the newest N matches. */
  windowed: number | null
}
export function memberSummary(mine: MyRecord): MemberSummary {
  const best = bestBeat(mine.perGame)
  return {
    medals: medalCount(mine.perGame.map((g) => g.beaten)),
    matches: mine.perGame.reduce((n, g) => n + g.total, 0),
    best: best ? `best: beat ${personaFor(best.level).name} at ${PRODUCT.games[best.game].displayName}` : null,
    windowed: mine.window,
  }
}

/** The chip at the end of a game row: w win, l loss, d draw, s streak. */
export function resultChip(g: Pick<MyGameStats, 'streak' | 'lastOutcome'>): { kind: 'w' | 'l' | 'd' | 's'; text: string } | null {
  if (g.streak > 1) return { kind: 's', text: `${g.streak} wins in a row` }
  if (g.lastOutcome === 'human') return { kind: 'w', text: 'Last: win' }
  if (g.lastOutcome === 'ai') return { kind: 'l', text: 'Last: loss' }
  if (g.lastOutcome === 'draw') return { kind: 'd', text: 'Last: draw' }
  return null
}
