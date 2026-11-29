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
    expect(out.session).toBe(rated)
  })
})
