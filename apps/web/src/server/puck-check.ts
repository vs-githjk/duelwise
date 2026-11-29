import puckRegistry from '@duelwise/agents/registry/puck.json'
import { NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import { puckCore } from '@duelwise/core/src/games/puck/core'
import type { MatchRecordV1 } from '@duelwise/core/src/match-record'
import type { Level } from '@duelwise/core/src/product'
import type { Registry } from '@duelwise/agents/src/registry'
import { playedModel } from '@duelwise/agents/src/puck/models'
import { parsePolicy, type PuckPolicy } from '@duelwise/agents/src/puck/policy-js'
import { PuckMatch } from '../games/puck/loop'
import type { AgentCheck } from './agent-check'

/**
 * The server's check of a Glasscut record: the opponent is rebuilt from the record's seed and level and played again, tick by
 * tick, against the person's held codes from the record, and the code it feeds seat 1 must equal the record's held seat 1 code on
 * every tick. The opponent is the synchronous one the page plays (games/puck/loop.ts, decided inside tick() from the shipped
 * network with no onnxruntime), a pure function of the seed and the person's inputs, so an edited, delayed or dropped opponent
 * input is a mismatch. Call it only after replay() accepted the record. Never throws.
 */

/** The longest match is 10 minutes (HARD_CAP_FRAMES), 18,000 decisions of about 77k multiply-adds each: a few seconds on a server core. A check that cannot finish is "unverified", never "forged". */
export const PUCK_CHECK_BUDGET_MS = 20_000

/** The time budget is read this often (every 64 ticks, about 32 decisions). */
const CLOCK_EVERY = 64

export interface PuckMismatch {
  level: Level
  /** The first tick whose seat 1 code differs. */
  tick: number
  recorded: number
  expected: number
  coreVersion: string
  agentVersion: string
}

export interface PuckCheckOptions {
  /** Bytes of a network file under public/ (a path such as "agents/puck/v2/hard.onnx"). Throws when the file is missing. */
  loadModel: (path: string) => Promise<Uint8Array>
  /** Wall-clock budget, ms. Default PUCK_CHECK_BUDGET_MS. */
  budgetMs?: number
  /** Clock; tests inject one. */
  now?: () => number
  /** The registry the played network and the served version come from (tests). */
  registry?: Registry
  /** How a differing seat 1 code is reported: "forged" (default), or "unverified" while a new engine is being watched (the match is then not counted, and the caller treats it as unplayed). */
  mismatchAs?: 'forged' | 'unverified'
  /** Called once with the first mismatch, so each one can be logged with its game, level, tick and browser class. */
  onMismatch?: (m: PuckMismatch) => void
}

/** The agent version the server serves for a level: the registry's, as matches.ts agentVersionFor reads it. */
function servedVersion(reg: Registry, level: Level): string {
  return reg.levels[level]?.version ?? (reg as { champion?: string }).champion ?? 'v1'
}

export async function checkPuckMoves(rec: MatchRecordV1, opts: PuckCheckOptions): Promise<AgentCheck> {
  try {
    if (rec.game !== 'puck') return { kind: 'unverified', reason: `${rec.game} is not Glasscut` }
    if (rec.humanSeat !== 0) return { kind: 'unverified', reason: 'only a person in seat 0 can be checked' }
    if (rec.coreVersion !== puckCore.version) return { kind: 'unverified', reason: `the record is for core ${rec.coreVersion}, the server plays ${puckCore.version}` }
    const reg = opts.registry ?? (puckRegistry as unknown as Registry)
    const level = rec.agent.level
    if (rec.agent.version !== servedVersion(reg, level)) return { kind: 'unverified', reason: `the record is for opponent ${rec.agent.version}, the server plays ${servedVersion(reg, level)}` }
    const model = playedModel(reg, level)
    if (!model.measured) return { kind: 'unverified', reason: 'the opponent for this level is a preview with no fixed play' }
    const now = opts.now ?? Date.now
    const deadline = now() + (opts.budgetMs ?? PUCK_CHECK_BUDGET_MS)

    let policy: PuckPolicy | undefined
    if (model.path !== null) {
      try {
        policy = parsePolicy(await opts.loadModel(model.path))
      } catch (e) {
        return { kind: 'unverified', reason: `opponent could not start on the server: ${e instanceof Error ? e.message : String(e)}` }
      }
    }

    const m = new PuckMatch(rec.seed, level, 'pip', true, false, policy)
    const acts = rec.actions
    let i = 0
    let held0 = NO_INPUT
    let held1 = NO_INPUT
    for (let tick = 0; !m.over; tick++) {
      while (i < acts.length && acts[i]![0] === tick) {
        const [, seat, a] = acts[i]!
        if (seat === 0) held0 = a
        else held1 = a
        i++
      }
      if (tick % CLOCK_EVERY === 0 && now() > deadline) return { kind: 'unverified', reason: 'the server check ran out of time' }
      m.tick(held0)
      if (m.inputs[1] !== held1) {
        const reason = `seat 1 code at tick ${tick} is ${held1}, the seeded ${level} opponent plays ${m.inputs[1]}`
        opts.onMismatch?.({ level, tick, recorded: held1, expected: m.inputs[1], coreVersion: rec.coreVersion, agentVersion: rec.agent.version })
        if (opts.mismatchAs === 'unverified') return { kind: 'unverified', reason: `${reason}; this opponent is still being watched, so a difference is not counted` }
        return { kind: 'forged', reason }
      }
    }
    return { kind: 'verified' }
  } catch (e) {
    return { kind: 'unverified', reason: `the server check failed: ${e instanceof Error ? e.message : String(e)}` }
  }
}
