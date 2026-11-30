import { describe, expect, test } from 'bun:test'
import { chooseSlowPractice, clearSlowStart, getSlowStart, offerSlowStart, slowPracticeCopy } from './slow-start'

describe('slow start offer', () => {
  test('starts empty, offers the button, and tapping it runs the choice once and keeps the copy', () => {
    clearSlowStart()
    expect(getSlowStart()).toEqual({ phase: 'none' })
    let chosen = 0
    offerSlowStart('four', () => { chosen++ })
    expect(getSlowStart()).toMatchObject({ phase: 'offer', game: 'four' })
    chooseSlowPractice()
    chooseSlowPractice()
    expect(chosen).toBe(1)
    expect(getSlowStart()).toMatchObject({ phase: 'chosen', game: 'four' })
  })

  test('a start that settles before the tap removes the offer', () => {
    offerSlowStart('four', () => {})
    clearSlowStart('offer')
    expect(getSlowStart()).toEqual({ phase: 'none' })
  })

  test('settling does not erase the notice after the button was tapped', () => {
    offerSlowStart('chess', () => {})
    chooseSlowPractice()
    clearSlowStart('offer')
    expect(getSlowStart()).toMatchObject({ phase: 'chosen' })
    clearSlowStart()
    expect(getSlowStart()).toEqual({ phase: 'none' })
  })

  test('the copy follows each game rule: a loss, except Stormglass whose unplayed start is free', () => {
    expect(slowPracticeCopy('four')).toBe('Playing Practice now. If the rated start already reached us, it counts as a loss.')
    expect(slowPracticeCopy('puck')).toContain('counts as a loss')
    expect(slowPracticeCopy('fleet')).toContain('no rating change')
    expect(slowPracticeCopy('fleet')).not.toContain('loss')
  })

  test('no dashes in the copy', () => {
    for (const g of ['four', 'fleet'] as const) expect(slowPracticeCopy(g)).not.toMatch(/[\u2013\u2014]/)
  })
})
