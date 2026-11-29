import { describe, expect, spyOn, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { NO_INPUT } from '@duelwise/core/src/games/puck/constants'
import { play } from './agent-check-fixtures'
import { playRecord } from './puck-check-play'
import { serverVerifyAgent } from './verify-agent'

describe('serverVerifyAgent: what production passes to the finish handler', () => {
  test('re-runs the real opponent: a record the shipped Four Easy agent did not play is rejected', async () => {
    // The fixture opponent draws random legal columns; the shipped Easy net plays differently, so this is a forged record to the real check.
    const rec = await play('four', 41, undefined, 'easy')
    const out = await serverVerifyAgent({ NODE_ENV: 'production' })(rec)
    expect(out.kind).toBe('forged')
  })

  test('the DUELWISE_AGENT_CHECK=off test switch does nothing in a production build, and works elsewhere', async () => {
    const rec = await play('four', 42, undefined, 'easy')
    expect((await serverVerifyAgent({ NODE_ENV: 'production', DUELWISE_AGENT_CHECK: 'off' })(rec)).kind).toBe('forged')
    expect((await serverVerifyAgent({ NODE_ENV: 'development', DUELWISE_AGENT_CHECK: 'off' })(rec)).kind).toBe('verified')
    expect((await serverVerifyAgent({ NODE_ENV: 'development' })(rec)).kind).toBe('forged')
  })

  test('Glasscut: a seat 1 code the server opponent does not play is unverified (not counted, not forged) and is logged with its game, level, tick and browser class', async () => {
    // TODO 2026-12-06: flip mismatchAs to 'forged' in verify-agent.ts once a week of production logs shows zero honest mismatches.
    const { record } = await playRecord('champion', 11)
    const i = record.actions.findIndex((a) => a[1] === 1 && a[2] !== NO_INPUT)
    const bad = { ...record, device: 'phone' as const, input: 'touch' as const, actions: record.actions.map((a, j) => (j === i ? ([a[0], a[1], (a[2] + 1031) % NO_INPUT] as typeof a) : a)) }
    const warn = spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const out = await serverVerifyAgent({ NODE_ENV: 'production' })(bad)
      expect(out.kind).toBe('unverified')
      const line = warn.mock.calls.map((c) => String(c[0])).find((l) => l.includes('puck mismatch'))
      expect(line).toBeDefined()
      expect(line).toContain('level=champion')
      expect(line).toContain(`tick=${record.actions[i]![0]}`)
      expect(line).toContain('browser=phone/touch')
      expect(line).toContain(`core=${record.coreVersion}`)
      expect(line).toContain(`agent=${record.agent.version}`)
      expect(line).toContain(`match=${record.matchId}`)
      expect(line).toContain('engine=unknown')
    } finally {
      warn.mockRestore()
    }
    expect((await serverVerifyAgent({ NODE_ENV: 'production' })(record)).kind).toBe('verified')
  }, 60_000)

  test('Glasscut mismatch log: carries the match id and an engine class from the finish request, never the browser string', async () => {
    const { record } = await playRecord('champion', 12)
    const i = record.actions.findIndex((a) => a[1] === 1 && a[2] !== NO_INPUT)
    const bad = { ...record, actions: record.actions.map((a, j) => (j === i ? ([a[0], a[1], (a[2] + 1031) % NO_INPUT] as typeof a) : a)) }
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
    const warn = spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect((await serverVerifyAgent({ NODE_ENV: 'production' }, ua)(bad)).kind).toBe('unverified')
      const line = warn.mock.calls.map((c) => String(c[0])).find((l) => l.includes('puck mismatch'))!
      expect(line).toContain(`match=${record.matchId}`)
      expect(line).toContain('engine=webkit')
      expect(line).not.toContain('iPhone OS')
      expect(line).not.toContain('Mozilla')
    } finally {
      warn.mockRestore()
    }
  }, 60_000)

  test('Glasscut ignores the DUELWISE_AGENT_CHECK=off dev switch, so the e2e server runs the real puck check while every other game stays off', async () => {
    const { record } = await playRecord('hard', 21)
    const i = record.actions.findIndex((a) => a[1] === 1 && a[2] !== NO_INPUT)
    const bad = { ...record, actions: record.actions.map((a, j) => (j === i ? ([a[0], a[1], (a[2] + 1031) % NO_INPUT] as typeof a) : a)) }
    const warn = spyOn(console, 'warn').mockImplementation(() => {})
    try {
      // A tampered record is not "verified" under the off switch (it would be for any other game), and an honest one is.
      expect((await serverVerifyAgent({ NODE_ENV: 'development', DUELWISE_AGENT_CHECK: 'off' })(bad)).kind).toBe('unverified')
    } finally {
      warn.mockRestore()
    }
    expect((await serverVerifyAgent({ NODE_ENV: 'development', DUELWISE_AGENT_CHECK: 'off' })(record)).kind).toBe('verified')
  }, 60_000)

  test('both entry points that finish a match use it (the server function and the /api/finish beacon route)', () => {
    expect(readFileSync(new URL('./matches.ts', import.meta.url), 'utf8')).toContain("await import('./finish-options')")
    expect(readFileSync(new URL('./matches.ts', import.meta.url), 'utf8')).toMatch(/serverFinishOptions\(.*user-agent/)
    expect(readFileSync(new URL('./finish-route.ts', import.meta.url), 'utf8')).toMatch(/serverFinishOptions\(.*user-agent/)
  })
})
