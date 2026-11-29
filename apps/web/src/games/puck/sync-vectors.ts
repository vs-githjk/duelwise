import { GRID, NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import { createBot } from '@duelwise/core/src/games/puck/bots'
import { observe } from '@duelwise/core/src/games/puck/core'
import { unitToCell } from '@duelwise/core/src/games/puck/input'
import type { Level } from '@duelwise/core/src/product'
import type { PuckPolicy } from '@duelwise/agents/src/puck/policy-js'
import { PuckMatch } from './loop'

// The scripted person the opponent vectors are played against: the striker bot on seat 0, deciding every second tick
// (what the page's ?autoplay does). Used by sync-opponent.test.ts and by the script that writes opponent-vectors.json.

export const VECTOR_TICKS = 3000
export const VECTOR_SEEDS = [11, 4242]
export const VECTOR_LEVELS: Level[] = ['easy', 'medium', 'hard', 'champion']

export interface VectorRun {
  /** [tick, seat 1 code] for every tick whose code is not NO_INPUT. */
  codes: [number, number][]
  ticks: number
}

/** Plays a match against the scripted person and returns the codes seat 1 was fed. `each` sees every tick before it runs. */
export function playVector(seed: number, level: Level, policy: PuckPolicy | undefined, each?: (m: PuckMatch, tick: number) => void): VectorRun {
  const m = new PuckMatch(seed, level, 'pip', true, false, policy)
  const person = createBot('striker', seed + 1)
  const codes: [number, number][] = []
  let ticks = 0
  for (; ticks < VECTOR_TICKS && !m.over; ticks++) {
    each?.(m, ticks)
    let code = NO_INPUT
    if (m.s.frame % 2 === 0) {
      const t = person.act(observe(m.s, 0))
      code = unitToCell(t[0]) + GRID * unitToCell(t[1])
    }
    m.tick(code)
    if (m.inputs[1] !== NO_INPUT) codes.push([ticks, m.inputs[1]])
  }
  return { codes, ticks }
}
