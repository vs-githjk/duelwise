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

/**
 * Every start owns a token. Only the newest token may raise or clear the offer, so a start from a page the player already left
 * (its timer still armed, or its answer arriving late) cannot show an offer on the next page or wipe that page's real one.
 */
let current = 0

/** A new start begins: it takes the offer slot, and whatever the start before it left behind is dropped. */
export function newSlowStart(): number {
  current++
  clearSlowStart()
  return current
}

/** The page that owns `token` is gone: its pending offer (and any late call with that token) does nothing from now on. */
export function cancelSlowStart(token: number): void {
  if (token !== current) return
  current++
  clearSlowStart()
}

export function offerSlowStart(token: number, game: GameId, onChoose: () => void): void {
  if (token !== current) return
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

/** Clears the offer (`only: 'offer'` leaves the notice after a tap) or everything. With a `token`, only that start's own call counts. */
export function clearSlowStart(only?: 'offer', token?: number): void {
  if (token !== undefined && token !== current) return
  if (only === 'offer' && state.phase === 'chosen') return
  if (state.phase === 'none') return
  choose = null
  state = { phase: 'none' }
  emit()
}

/**
 * What leaving the rated start behind costs, per the server rules (resign.ts): a signed-in player takes a loss, except in Stormglass,
 * whose start with no shot stored is closed without a rating change. A guest's resigned row moves no rating and is in no record, so a guest hears no loss line.
 */
export function slowPracticeCopy(game: GameId, signedIn: boolean): string {
  if (!signedIn) return 'Playing Practice now.'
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
