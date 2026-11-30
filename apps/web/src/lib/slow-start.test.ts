import { describe, expect, test } from 'bun:test'
import { cancelSlowStart, chooseSlowPractice, clearSlowStart, getSlowStart, newSlowStart, offerSlowStart, slowPracticeCopy } from './slow-start'

describe('slow start offer', () => {
  test('starts empty, offers the button, and tapping it runs the choice once and keeps the copy', () => {
    clearSlowStart()
    expect(getSlowStart()).toEqual({ phase: 'none' })
    let chosen = 0
    offerSlowStart(newSlowStart(), 'four', () => { chosen++ })
    expect(getSlowStart()).toMatchObject({ phase: 'offer', game: 'four' })
    chooseSlowPractice()
    chooseSlowPractice()
    expect(chosen).toBe(1)
    expect(getSlowStart()).toMatchObject({ phase: 'chosen', game: 'four' })
  })

  test('a start that settles before the tap removes the offer', () => {
    offerSlowStart(newSlowStart(), 'four', () => {})
    clearSlowStart('offer')
    expect(getSlowStart()).toEqual({ phase: 'none' })
  })

  test('settling does not erase the notice after the button was tapped', () => {
    offerSlowStart(newSlowStart(), 'chess', () => {})
    chooseSlowPractice()
    clearSlowStart('offer')
    expect(getSlowStart()).toMatchObject({ phase: 'chosen' })
    clearSlowStart()
    expect(getSlowStart()).toEqual({ phase: 'none' })
  })

  test('the copy follows each game rule: a signed-in player takes a loss, except Stormglass whose unplayed start is free', () => {
    expect(slowPracticeCopy('four', true)).toBe('Playing Practice now. If the rated start already reached us, it counts as a loss.')
    expect(slowPracticeCopy('puck', true)).toContain('counts as a loss')
    expect(slowPracticeCopy('fleet', true)).toContain('no rating change')
    expect(slowPracticeCopy('fleet', true)).not.toContain('loss')
  })

  test('a guest has no rating or record to lose, so the copy has no loss line', () => {
    for (const g of ['four', 'puck', 'fleet'] as const) {
      expect(slowPracticeCopy(g, false)).toBe('Playing Practice now.')
    }
  })

  test('input A: the old page is left before its timer fires, so its late offer shows nothing on the next page', () => {
    clearSlowStart()
    const four = newSlowStart()
    cancelSlowStart(four) // Four's page unmounts (the player tapped All games)
    newSlowStart() // Chess begins its own start
    offerSlowStart(four, 'four', () => {}) // Four's timer still fires at 1.5 s
    expect(getSlowStart()).toEqual({ phase: 'none' })
  })

  test('input B: the old start answering late does not wipe the new page\'s offer', () => {
    clearSlowStart()
    const old = newSlowStart()
    const fresh = newSlowStart()
    offerSlowStart(fresh, 'chess', () => {})
    clearSlowStart('offer', old) // the old start settles late
    expect(getSlowStart()).toMatchObject({ phase: 'offer', game: 'chess' })
    clearSlowStart('offer', fresh)
    expect(getSlowStart()).toEqual({ phase: 'none' })
  })

  test('a new begin cancels the pending offer of the one before it', () => {
    clearSlowStart()
    const first = newSlowStart()
    const second = newSlowStart()
    offerSlowStart(first, 'four', () => {})
    expect(getSlowStart()).toEqual({ phase: 'none' })
    offerSlowStart(second, 'four', () => {})
    expect(getSlowStart()).toMatchObject({ phase: 'offer' })
  })

  test('no dashes in the copy', () => {
    for (const g of ['four', 'fleet'] as const) for (const signedIn of [true, false]) expect(slowPracticeCopy(g, signedIn)).not.toMatch(/[\u2013\u2014]/)
  })
})
