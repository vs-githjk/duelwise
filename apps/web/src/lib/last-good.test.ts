import { describe, expect, test } from 'bun:test'
import { readKeepingLast, type LastGood } from './last-good'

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
