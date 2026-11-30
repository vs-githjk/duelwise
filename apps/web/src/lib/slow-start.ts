import { useSyncExternalStore } from 'react'
import type { GameId } from '@duelwise/core/src/product'

/**
 * The "Connecting" offer for a rated start that is taking a while. One flag for the whole site, like the Practice pick: a player is on
 * one game page at a time. The match recorder raises it (offerSlowStart) when a rated start is slow; GameShell shows it.
 * `offer`: the button is on screen. `chosen`: the player picked Practice, and the notice about the late rated start stays up.
 */
export type SlowStart = { phase: 'none' } | { phase: 'offer' | 'chosen'; game: GameId }

let state: SlowStart = { phase: 'none' }
let choose: (() => void) | null = null
const listeners = new Set<() => void>()
const emit = () => { for (const l of [...listeners]) l() }

export const getSlowStart = (): SlowStart => state

export function offerSlowStart(game: GameId, onChoose: () => void): void {
  choose = onChoose
  state = { phase: 'offer', game }
  emit()
}

/** The player tapped "Play Practice instead". */
export function chooseSlowPractice(): void {
  if (state.phase !== 'offer') return
  const run = choose
  choose = null
  state = { phase: 'chosen', game: state.game }
  emit()
  run?.()
}

/** Clears the offer (`only: 'offer'` leaves the notice after a tap) or everything. */
export function clearSlowStart(only?: 'offer'): void {
  if (only === 'offer' && state.phase === 'chosen') return
  if (state.phase === 'none') return
  choose = null
  state = { phase: 'none' }
  emit()
}

/**
 * What leaving the rated start behind costs, per the server rules (resign.ts): a signed-in player takes a loss, except in Stormglass,
 * whose start with no shot stored is closed without a rating change. A guest has no rating to lose.
 */
export function slowPracticeCopy(game: GameId): string {
  return game === 'fleet'
    ? 'Playing Practice now. If the rated start already reached us, it is closed with no rating change.'
    : 'Playing Practice now. If the rated start already reached us, it counts as a loss.'
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useSlowStart(): SlowStart {
  return useSyncExternalStore(subscribe, getSlowStart, getSlowStart)
}
