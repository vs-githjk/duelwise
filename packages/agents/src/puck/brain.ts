import puckRegistry from '../../registry/puck.json'
import { NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import { OBS_FEATURES, VIEW_FEATURES, BIN_X, BIN_Y, binX, binY } from '@duelwise/core/src/games/puck/encode'
import { LEVEL_LIMITS } from '@duelwise/core/src/limiter'
import { SeatHands } from '@duelwise/core/src/games/puck/seat-hands'
import type { Level } from '@duelwise/core/src/product'
import { makeRng } from '@duelwise/core/src/rng'
import type { Rng } from '@duelwise/core/src/types'
import type { Registry } from '../registry'
import { detExp } from './exp'
import { playedModel } from './models'
import { policyLogits, type PuckPolicy } from './policy-js'
import { obsFromSeen, viewDue } from './view'

// The decision body of a Glasscut opponent, with no onnxruntime and no async: record the live view, and on the frames
// viewDue() lists read the delayed view plus the seat's own hand, get the action logits, sample a target bin on each axis
// and push it through the seat's SeatHands. The ORT agent (agent.ts, the measurement harness) and the synchronous page and
// server opponent (apps/web PuckMatch) both run this one body, so they cannot drift apart. Only where the logits come from
// differs: onnxruntime in the agent, policy-js (deterministic in every engine) in the page and the server.

/** A level is published once the registry holds a measured block for it. */
export function isPublished(level: Level): boolean {
  return Object.prototype.hasOwnProperty.call(puckRegistry.measured, level)
}

/** The network file a level plays, from the registry (see models.ts); null for Pip, which is a script. */
export function puckModelPath(level: Level, reg: Registry = puckRegistry as unknown as Registry): string | null {
  return playedModel(reg, level).path
}

export interface PuckDecisionTrace {
  frame: number
  /** The 23 features the policy read: the delayed view, then the seat's own hand. */
  seen: Float32Array
  /** The sim frame the delayed view was recorded at (frame minus this is the reaction time the agent really had). */
  viewFrame: number
  /** The target bin chosen on each axis; both -1 for the scripted Pip, which has no bins. */
  bins: [number, number]
  /** The mallet input code that went to the sim (NO_INPUT while the limiter holds nothing). */
  code: number
}

export interface BrainOpts {
  /** Take the likeliest target bin at every decision instead of sampling (parity and frame-for-frame tests). */
  greedy?: boolean
  /** Called at every decision with the model input and the chosen bins (measurement and tests). */
  onDecision?: (trace: PuckDecisionTrace) => void
}

export interface Logits {
  x: ArrayLike<number> & { length: number }
  y: ArrayLike<number> & { length: number }
}

/** Soft sampling with the repo's deterministic exp (exp.ts), so a seeded draw lands on the same bin in every engine. */
export function sampleBin(logits: ArrayLike<number> & { length: number }, rng: Rng, greedy: boolean): number {
  let max = -Infinity
  for (let i = 0; i < logits.length; i++) max = Math.max(max, logits[i]!)
  if (greedy) {
    for (let i = 0; i < logits.length; i++) if (logits[i] === max) return i
    return 0
  }
  let sum = 0
  const p = new Float64Array(logits.length)
  for (let i = 0; i < logits.length; i++) {
    p[i] = detExp(logits[i]! - max)
    sum += p[i]!
  }
  let r = rng.float() * sum
  for (let i = 0; i < p.length; i++) {
    r -= p[i]!
    if (r < 0) return i
  }
  return p.length - 1
}

export class PuckBrain {
  private hands: SeatHands
  private rng: Rng = makeRng(0)
  private recorded = false
  private lastDecided = -1
  private readonly delayFrames: number
  private readonly seen = new Float32Array(OBS_FEATURES)

  /** `policy` null means the scripted Pip (no network); the policy-js path is `decide`, the caller-supplied logits path is `begin` then `finish`. */
  constructor(readonly level: Level, private seat: 0 | 1 = 1, readonly policy: PuckPolicy | null = null, private readonly opts: BrainOpts = {}) {
    this.delayFrames = LEVEL_LIMITS.puck[level].delayFrames
    this.hands = new SeatHands(0, seat, level)
  }

  reset(seed: number, atSeat?: 0 | 1): void {
    if (atSeat !== undefined) this.seat = atSeat
    this.hands = new SeatHands(seed, this.seat, this.level)
    this.rng = makeRng((seed + 104729 * (this.seat + 1)) >>> 0)
    this.recorded = false
    this.lastDecided = -1
  }

  /** Whether this frame needs the live view at all (a record, or a decision). The caller may skip building it otherwise. */
  needsView(frame: number): boolean {
    const due = viewDue(frame, this.delayFrames)
    return due.capture || due.decide || !this.recorded
  }

  /**
   * Records the live view when a later decision will want it. Returns the 23 features to feed the network when this frame is a
   * decision (the delayed view, then the hand as it is now), else null. The array is reused: copy it to keep it.
   */
  begin(live: Float32Array, frame: number): Float32Array | null {
    if (!(live instanceof Float32Array) || live.length !== OBS_FEATURES) throw new RangeError(`puck agent: expected ${OBS_FEATURES} features`)
    const due = viewDue(frame, this.delayFrames)
    if (due.capture || !this.recorded) {
      this.hands.limiter.record(live.subarray(0, VIEW_FEATURES), frame)
      this.recorded = true
    }
    if (!due.decide || frame === this.lastDecided) return null
    this.lastDecided = frame
    const seen = this.seen
    this.lastViewFrame = this.hands.limiter.viewInto(frame, seen, 0)
    seen.set(live.subarray(VIEW_FEATURES), VIEW_FEATURES)
    const st = this.hands.limiter.status(frame)
    seen[OBS_FEATURES - 2] = st.sinceChange
    seen[OBS_FEATURES - 1] = st.refused
    return seen
  }
  private lastViewFrame = 0

  /** Turns the logits for the features `begin` returned into the mallet input code (the scripted Pip ignores them: pass null). */
  finish(frame: number, logits: Logits | null): number {
    const seen = this.seen
    let ux: number
    let uy: number
    let bins: [number, number] = [-1, -1]
    if (logits === null) {
      const t = this.hands.bot('pip').act(obsFromSeen(seen))
      ux = t[0]
      uy = t[1]
    } else {
      if (logits.x.length !== BIN_X || logits.y.length !== BIN_Y) throw new Error('puck model has the wrong action heads')
      const greedy = this.opts.greedy === true
      bins = [sampleBin(logits.x, this.rng, greedy), sampleBin(logits.y, this.rng, greedy)]
      ux = binX(bins[0])
      uy = binY(bins[1])
    }
    const code = this.hands.act(ux, uy, frame)
    this.opts.onDecision?.({ frame, viewFrame: this.lastViewFrame, seen: seen.slice(), bins, code })
    return code
  }

  /** The whole decision in one synchronous call, with the logits from policy-js (or `logitsOf`). Returns NO_INPUT between decisions. */
  decide(live: Float32Array, frame: number, logitsOf?: (seen: Float32Array) => Logits): number {
    const seen = this.begin(live, frame)
    if (seen === null) return NO_INPUT
    if (this.policy === null && logitsOf === undefined) return this.finish(frame, null)
    return this.finish(frame, logitsOf ? logitsOf(seen) : policyLogits(this.policy!, seen))
  }
}
