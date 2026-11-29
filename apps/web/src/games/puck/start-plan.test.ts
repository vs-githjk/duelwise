import { describe, expect, test } from 'bun:test'
import type { Session } from '../../lib/match-recorder'
import { loadPolicy, openPuckMatch, switchesFor } from './start-plan'

const rated = { rated: true } as Session
const fixed = { rated: false } as Session
const asked = { autoplay: true, ff: 20 }

describe('the URL switches', () => {
  test('a rated session never gets a scripted hand or fast-forward, even with ?seed in the URL', () => {
    expect(switchesFor(asked, false, rated)).toEqual({ autoplay: false, ff: 1 })
    expect(switchesFor(asked, true, rated)).toEqual({ autoplay: false, ff: 1 })
  })
  test('a rematch (no fixed seed) is never scripted', () => {
    expect(switchesFor(asked, false, fixed)).toEqual({ autoplay: false, ff: 1 })
  })
  test('a fixed-seed, uncounted match keeps them', () => {
    expect(switchesFor(asked, true, fixed)).toEqual(asked)
  })
  test('a Practice or offline session is not counted, so a fixed seed there keeps them', () => {
    expect(switchesFor(asked, true, { rated: true, practice: true } as Session)).toEqual(asked)
  })
})

describe('opening a match', () => {
  test('a failed model load opens no server match', async () => {
    let began = 0
    const begin = async () => { began++; return rated }
    await expect(openPuckMatch(begin, 'hard', undefined, async () => { throw new Error('The opponent could not load (404).') })).rejects.toThrow('404')
    expect(began).toBe(0)
  })
  test('a 404 for the network file fails loadPolicy', async () => {
    await expect(loadPolicy('hard', async () => new Response('no', { status: 404 }))).rejects.toThrow('404')
  })
  test('the policy is loaded before begin is called', async () => {
    const order: string[] = []
    const out = await openPuckMatch(async () => { order.push('begin'); return rated }, 'easy', undefined, async () => { order.push('load'); return undefined })
    expect(order).toEqual(['load', 'begin'])
    if (out === 'stale') throw new Error('unexpected stale')
    expect(out.session).toBe(rated)
  })
})

describe('a page that moved on while the match opened', () => {
  const ratedRow = { rated: true, matchId: 'm1' } as Session
  test('not current after the load: begin is never called', async () => {
    let began = 0
    const out = await openPuckMatch(async () => { began++; return ratedRow }, 'easy', undefined, async () => undefined, () => false)
    expect(out).toBe('stale')
    expect(began).toBe(0)
  })
  test('not current after begin: the rated row is given up exactly once', async () => {
    const gaveUp: string[] = []
    let current = true
    const out = await openPuckMatch(async () => { current = false; return ratedRow }, 'easy', undefined, async () => undefined, () => current, (id) => gaveUp.push(id))
    expect(out).toBe('stale')
    expect(gaveUp).toEqual(['m1'])
  })
  test('still current: the session and policy come back and nothing is given up', async () => {
    const gaveUp: string[] = []
    const out = await openPuckMatch(async () => ratedRow, 'easy', undefined, async () => undefined, () => true, (id) => gaveUp.push(id))
    expect(out).not.toBe('stale')
    expect(gaveUp).toEqual([])
  })
})
