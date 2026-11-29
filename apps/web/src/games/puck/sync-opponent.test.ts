import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import type { Level } from '@duelwise/core/src/product'
import { createGameAgent } from '@duelwise/agents/src/puck/agent'
import { puckModelPath } from '@duelwise/agents/src/puck/brain'
import { parsePolicy, type PuckPolicy } from '@duelwise/agents/src/puck/policy-js'
import { OBS_FEATURES, liveObs } from '@duelwise/agents/src/puck/view'
import { PuckMatch } from './loop'
import { VECTOR_LEVELS, VECTOR_SEEDS, VECTOR_TICKS, playVector } from './sync-vectors'

const ROOT = join(import.meta.dir, '../../../../..')
const VECTORS = JSON.parse(readFileSync(join(ROOT, 'packages/core/src/games/puck/opponent-vectors.json'), 'utf8')) as Record<string, { codes: [number, number][]; ticks: number }>

function modelBytes(level: Level): Uint8Array | null {
  const path = puckModelPath(level)
  return path === null ? null : new Uint8Array(readFileSync(join(ROOT, 'apps/web/public', path)))
}
function policyOf(level: Level): PuckPolicy | undefined {
  const b = modelBytes(level)
  return b === null ? undefined : parsePolicy(b)
}

describe('the synchronous opponent: PuckMatch decides inside tick() for every level', () => {
  for (const level of VECTOR_LEVELS) {
    for (const seed of VECTOR_SEEDS) {
      test(`${level} seed ${seed} reproduces the committed code stream tick for tick`, () => {
        const want = VECTORS[`${level}:${seed}`]
        expect(want).toBeDefined()
        const got = playVector(seed, level, policyOf(level))
        expect(got.ticks).toBe(want!.ticks)
        expect(got.codes.length).toBeGreaterThan(100)
        expect(got.codes).toEqual(want!.codes)
      })
    }
  }


  for (const level of ['medium', 'hard', 'champion'] as const) {
    test(`${level}: the codes equal what createGameAgent (onnxruntime) answers on its own tick`, async () => {
      const bytes = modelBytes(level)!
      let decisions = 0
      let mismatches = 0
      for (const seed of VECTOR_SEEDS) {
        const frames: { frame: number; live: Float32Array }[] = []
        const run = playVector(seed, level, policyOf(level), (m) => {
          frames.push({ frame: m.s.frame, live: liveObs(m.s, 1) })
        })
        const byTick = new Map(run.codes)
        const agent = await createGameAgent(level, { seat: 1, modelBytes: bytes })
        agent.reset(seed)
        for (const { frame, live } of frames) {
          expect(live.length).toBe(OBS_FEATURES)
          const [code] = await agent.act(live, { frame })
          const mine = byTick.get(frame) ?? NO_INPUT
          if (code !== NO_INPUT) decisions++
          if (code !== mine) mismatches++
        }
        agent.dispose()
      }
      console.log(`[sync-opponent] ${level}: ${decisions} agent decisions, ${mismatches} code mismatches against onnxruntime`)
      expect(decisions).toBeGreaterThan(500)
      expect(mismatches).toBeLessThanOrEqual(Math.floor(decisions / 1000))
    })
  }

  test('Pip: the stream is exactly what the match played before the opponent moved into tick()', () => {
    for (const seed of VECTOR_SEEDS) {
      const want = VECTORS[`easy:${seed}`]!
      const got = playVector(seed, 'easy', undefined)
      expect(got.ticks).toBe(VECTOR_TICKS)
      expect(got.codes).toEqual(want.codes)
    }
  })
})
