import puckRegistry from '../../registry/puck.json'
import { NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import { OBS_FEATURES, BIN_X, BIN_Y } from '@duelwise/core/src/games/puck/encode'
import type { Level } from '@duelwise/core/src/product'
import type { AgentOpts, PreviewAgent } from '../agent-types'
import { OrtSession, type OrtSessionOpts } from '../runtime/ort-session'
import type { Registry } from '../registry'
import { PREVIEW_MODEL } from './models'
import { PuckBrain, isPublished, puckModelPath, type PuckDecisionTrace } from './brain'

// The Glasscut agents: Pip (Easy) is the scripted chaser; Marlow, Vesper and Sable are league-trained MLP policies
// (two 256 tanh layers, an x head of 11 and a y head of 9 over the seat's own half). Every level goes through the
// shared SeatHands, so the browser plays the way the training env and the measurement harness play: the same
// observation (encode.ts), the same delayed view (the seat's HumanLimiter), the same target noise, the same
// minimum hold, 30 decisions a second. The page calls act() with the live observation (view.ts liveObs) on every
// frame; the agent records and decides on the frames viewDue() lists and answers with the mallet input code
// (NO_INPUT between decisions, which keeps the held target). It never reads the live puck, the live opponent or the
// live score: only the delayed view and its own hand.

export interface PuckAgentOpts extends AgentOpts {
  /** Model bytes (tests and the measurement harness). Default: fetched from /agents/puck/, or read from the repo under Bun and Node. */
  modelBytes?: Uint8Array
  ort?: OrtSessionOpts
  /** Take the likeliest target bin at every decision instead of sampling (parity and frame-for-frame tests). */
  greedy?: boolean
  /** Called at every decision with the model input and the chosen bins (measurement and tests). */
  onDecision?: (trace: PuckDecisionTrace) => void
}

export type { PuckDecisionTrace }

/** What the page passes as `state`: the sim frame the live observation belongs to. */
export interface PuckTick {
  frame: number
}

export { isPublished }

export { PREVIEW_MODEL }

/** The network file a level plays, from the registry (see models.ts); null for Pip, which is a script. */
export function modelPath(level: Level, reg: Registry = puckRegistry as unknown as Registry): string | null {
  return puckModelPath(level, reg)
}

async function loadModel(path: string): Promise<Uint8Array> {
  if (typeof process !== 'undefined' && process.versions?.node && typeof window === 'undefined' && typeof WorkerGlobalScope === 'undefined') {
    const { readFile } = await import('node:fs/promises')
    const { fileURLToPath } = await import('node:url')
    // Plain string work, not `new URL(..., import.meta.url)`: Vite would try to bundle the model as an asset.
    const root = fileURLToPath(import.meta.url).replace(/[/\\]packages[/\\]agents[/\\]src[/\\]puck[/\\]agent\.ts$/, '')
    return new Uint8Array(await readFile(`${root}/apps/web/public/${path}`))
  }
  const res = await fetch(`/${path}`)
  if (!res.ok) throw new Error(`puck model ${path}: HTTP ${res.status}`)
  return new Uint8Array(await res.arrayBuffer())
}

export async function createGameAgent(level: Level, opts: PuckAgentOpts = {}): Promise<PreviewAgent> {
  const seat: 0 | 1 = opts.seat ?? 1
  const path = modelPath(level)
  const session = path === null ? null : await OrtSession.create(opts.modelBytes ?? (await loadModel(path)), opts.ort)
  const input = session?.inputNames[0] ?? ''
  const width = session?.inputWidth ?? OBS_FEATURES
  if (session && width !== OBS_FEATURES) throw new Error(`puck model takes ${width} features; expected ${OBS_FEATURES}`)
  const brain = new PuckBrain(level, seat, null, { greedy: opts.greedy, onDecision: opts.onDecision })
  let disposed = false

  return {
    // Published means a measured block in the registry (P11); until then every level is the In training treatment.
    preview: !isPublished(level),
    reset(seed, atSeat) {
      brain.reset(seed, atSeat)
    },
    async act(obs, state) {
      if (disposed) throw new Error('agent disposed')
      const live = obs as Float32Array
      const { frame } = state as PuckTick
      const seen = brain.begin(live, frame)
      if (seen === null) return [NO_INPUT]
      if (session === null) return [brain.finish(frame, null)]
      const out = await session.run(input, seen, [1, OBS_FEATURES])
      const heads = Object.values(out)
      if (heads.length < 2 || heads[0]!.length !== BIN_X || heads[1]!.length !== BIN_Y) throw new Error('puck model has the wrong action heads')
      return [brain.finish(frame, { x: heads[0]!, y: heads[1]! })]
    },
    dispose() {
      if (disposed) return
      disposed = true
      void session?.dispose()
    },
  }
}
