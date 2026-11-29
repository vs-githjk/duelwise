import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { replay } from '@duelwise/core/src/replay'
import type { MatchRecordV1 } from '@duelwise/core/src/match-record'
import { checkPuckMoves } from './puck-check'
import { loadFromPublic } from './puck-check-play'

// Records a real browser made (Chromium and WebKit iPhone 15, a scripted hand and no person: apps/web/e2e/puck.spec.ts with PUCK_CAPTURE=<dir>).
// The server's check, run in Bun, must accept every one: this is the proof that the policy bits and the sim agree across engines on whole matches.

const DIR = join(import.meta.dir, 'puck-check-fixtures')
const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()

describe('browser-made Glasscut records verify on the server', () => {
  test('there are two records from each engine', () => {
    expect(files.filter((f) => f.startsWith('chromium-')).length).toBe(2)
    expect(files.filter((f) => f.startsWith('webkit-')).length).toBe(2)
  })

  for (const f of files) {
    test(`${f}: replay accepts it and the server's opponent plays every seat 1 code`, async () => {
      const rec = JSON.parse(readFileSync(join(DIR, f), 'utf8')) as MatchRecordV1
      expect(rec.game).toBe('puck')
      expect(rec.result).not.toBeNull()
      expect(replay(rec).ok).toBe(true)
      // The default mismatch answer is "forged", the stricter one: a differing code from another engine would fail here by name.
      const out = await checkPuckMoves(rec, { loadModel: loadFromPublic })
      expect(out, JSON.stringify(out)).toEqual({ kind: 'verified' })
    }, 60_000)
  }
})
