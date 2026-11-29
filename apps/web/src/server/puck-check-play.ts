import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GRID, NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import { createBot } from '@duelwise/core/src/games/puck/bots'
import { observe, puckCore } from '@duelwise/core/src/games/puck/core'
import { unitToCell } from '@duelwise/core/src/games/puck/input'
import type { MatchRecordV1 } from '@duelwise/core/src/match-record'
import type { Level } from '@duelwise/core/src/product'
import { makeRng } from '@duelwise/core/src/rng'
import { puckModelPath } from '@duelwise/agents/src/puck/brain'
import { parsePolicy, type PuckPolicy } from '@duelwise/agents/src/puck/policy-js'
import { PuckMatch } from '../games/puck/loop'
import { createMatchRecorder } from '../lib/match-recorder'

// Test support for the Glasscut server check: plays a whole match headless, the way the page does (the synchronous opponent
// inside PuckMatch.tick, both seats' held codes through the recorder), against a scripted person whose aim, rests and pace
// vary with the seed. Not imported by any production file.

const PUBLIC = join(import.meta.dir, '../../public')

/** Reads a model file from the repo's public folder (what the server reads in a source checkout). */
export const loadFromPublic = async (path: string): Promise<Uint8Array> => new Uint8Array(readFileSync(join(PUBLIC, path)))

export function policyFor(level: Level): PuckPolicy | undefined {
  const path = puckModelPath(level)
  return path === null ? undefined : parsePolicy(new Uint8Array(readFileSync(join(PUBLIC, path))))
}

export type Person = (frame: number, m: PuckMatch) => number

/** A scripted person: the striker bot's aim with noise, decisions every `every` ticks, and rests that hold the last target. */
export function scriptedPerson(seed: number, kind: 'striker' | 'goalie' | 'shadow' = 'striker'): Person {
  const rng = makeRng(seed ^ 0x5bd1e995)
  const bot = createBot(kind, seed + 1)
  const every = [2, 3, 4, 6][Math.floor(rng.float() * 4)]!
  const jitter = rng.float() * 0.12
  const restOdds = rng.float() * 0.015
  let restLeft = 0
  return (frame, m) => {
    if (restLeft > 0) {
      restLeft--
      return NO_INPUT
    }
    if (rng.float() < restOdds) restLeft = 30 + Math.floor(rng.float() * 90)
    if (frame % every !== 0) return NO_INPUT
    const t = bot.act(observe(m.s, 0))
    const ux = Math.max(-1, Math.min(1, t[0] + (rng.float() - 0.5) * jitter))
    const uy = Math.max(-1, Math.min(1, t[1] + (rng.float() - 0.5) * jitter))
    return unitToCell(ux) + GRID * unitToCell(uy)
  }
}

export interface PlayedMatch {
  record: MatchRecordV1
  /** The sim at the end, for comparing the record's result with the server's own. */
  match: PuckMatch
  ticks: number
}

/** Plays a match to its end (or `maxTicks`, which a record must not use) and returns the record the page would upload. */
export async function playRecord(level: Level, seed: number, person: Person = scriptedPerson(seed), version = 'v1', matchId = `m-${level}-${seed}`): Promise<PlayedMatch> {
  const m = new PuckMatch(seed, level, 'pip', true, false, policyFor(level))
  const rec = createMatchRecorder({ game: 'puck', matchId, seed, humanSeat: 0, agent: { version, level }, trainingAllowed: false, device: 'desktop', input: 'mouse' })
  let ticks = 0
  while (!m.over) {
    const f = m.s.frame
    const code = person(f, m)
    m.tick(code)
    rec.recordAction(f, 0, code)
    rec.recordAction(f, 1, m.inputs[1])
    ticks++
  }
  const done = await rec.finish(puckCore, m.s)
  if (!done.ok) throw new Error(`the page's own replay refused a headless record: ${done.error}`)
  return { record: done.record, match: m, ticks }
}
