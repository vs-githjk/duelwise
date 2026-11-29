import { describe, expect, test } from 'bun:test'
import { NO_INPUT, HARD_CAP_FRAMES, CAP_FRAMES } from '@duelwise/core/src/games/puck/constants'
import { PuckBrain } from '@duelwise/agents/src/puck/brain'
import { liveObs } from '@duelwise/agents/src/puck/view'
import { checkPuckMoves } from './puck-check'
import { loadFromPublic, playRecord, policyFor, type Person } from './puck-check-play'

// The worst case for the server's CPU: Sable (the strongest opponent) in a match that goes deep into sudden death. The person
// is a second Sable on seat 0 (no limits), which keeps the score level; seed 61 is the longest of 78 seeds searched (28,108
// ticks, tied at 6 minutes, settled in sudden death). A match to the 36,000 tick hard cap needs a tie to last 4 more minutes,
// which no searched seed did, so the time is measured on that long match and scaled to the cap: both the decisions (one per
// 2 ticks) and the sim steps grow linearly with ticks, so the scaling is exact up to noise.

describe('the worst case: Sable in a very long match', () => {
  test('the check of a 28,000 tick Sable match, scaled to the 36,000 tick hard cap, takes under 6,000 ms', async () => {
    const policy = policyFor('champion')!
    const brain = new PuckBrain('champion', 0, policy)
    brain.reset(61 + 99, 0)
    const person: Person = (frame, m) => (brain.needsView(frame) ? brain.decide(liveObs(m.s, 0), frame) : NO_INPUT)
    const { record, ticks } = await playRecord('champion', 61, person)
    expect(ticks).toBeGreaterThan(CAP_FRAMES + 5000)
    expect(ticks).toBeLessThanOrEqual(HARD_CAP_FRAMES)

    // The first run loads and parses the network; the measured run is the second, like a warm server.
    await checkPuckMoves(record, { loadModel: loadFromPublic })
    const t0 = performance.now()
    const out = await checkPuckMoves(record, { loadModel: loadFromPublic })
    const ms = performance.now() - t0
    expect(out).toEqual({ kind: 'verified' })

    const decisions = Math.ceil(ticks / 2)
    const atCap = (ms * HARD_CAP_FRAMES) / ticks
    console.log(`[puck-check-bench] ${ticks} ticks, ${decisions} decisions: ${ms.toFixed(0)} ms measured; scaled to ${HARD_CAP_FRAMES} ticks (${HARD_CAP_FRAMES / 2} decisions): ${atCap.toFixed(0)} ms`)
    expect(atCap).toBeLessThan(6000)
  }, 120_000)
})
