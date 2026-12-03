import { describe, expect, test } from 'bun:test'
import { readKeepingLast, seedLastGood, type LastGood } from './last-good'

const down = () => Promise.reject(new TypeError('Failed to fetch'))
const never = () => false

describe('readKeepingLast', () => {
  test('a refresh that fails on a dropped connection keeps the previous data', async () => {
    const last: LastGood<string> = { value: undefined }
    expect(await readKeepingLast(async () => 'first', last, true)).toBe('first')
    expect(await readKeepingLast(down, last, true)).toBe('first')
    expect(await readKeepingLast(async () => 'second', last, true)).toBe('second')
    expect(await readKeepingLast(down, last, true)).toBe('second')
  })
  test('with no earlier answer, or on the server, or for a failure that is not the connection, the error still throws', async () => {
    const empty: LastGood<string> = { value: undefined }
    await expect(readKeepingLast(down, empty, true)).rejects.toThrow('Failed to fetch')
    const kept: LastGood<string> = { value: 'old' }
    await expect(readKeepingLast(down, kept, false)).rejects.toThrow('Failed to fetch')
    await expect(readKeepingLast(() => Promise.reject(new Error('boom')), kept, true, never)).rejects.toThrow('boom')
  })
  test('the server never stores an answer', async () => {
    const last: LastGood<string> = { value: undefined }
    await readKeepingLast(async () => 'x', last, false)
    expect(last.value).toBeUndefined()
  })
})

describe('seedLastGood', () => {
  test('a direct load seeds the answer so the first failed refresh keeps it; the server never seeds; a later answer is not replaced', async () => {
    const last: LastGood<string> = { value: undefined }
    seedLastGood(last, 'hydrated', false)
    expect(last.value).toBeUndefined()
    seedLastGood(last, 'hydrated', true)
    expect(await readKeepingLast(down, last, true)).toBe('hydrated')
    expect(await readKeepingLast(async () => 'fresh', last, true)).toBe('fresh')
    seedLastGood(last, 'hydrated', true)
    expect(last.value).toBe('fresh')
  })
  test('an older read that finishes after a newer one does not overwrite it', async () => {
    const last: LastGood<string> = { value: undefined }
    let finishOld!: (v: string) => void
    const old = readKeepingLast(() => new Promise<string>((r) => { finishOld = r }), last, true)
    await readKeepingLast(async () => 'newer', last, true)
    finishOld('older')
    expect(await old).toBe('older')
    expect(last.value).toBe('newer')
  })
})
