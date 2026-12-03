import { looksOffline } from '../components/ErrorBoundary'

/** The last good answer of one read, kept in the browser tab only. */
export interface LastGood<T> {
  value: T | undefined
  /** Counts reads as they start, so an older read that finishes late never replaces a newer answer. */
  issued?: number
  /** The count of the read that produced `value`. */
  stored?: number
}

/** Seeds the last good answer from data the page already shows (the server's loader data on a direct load, which the browser loader never re-reads). Browser only; never replaces an answer. */
export function seedLastGood<T>(last: LastGood<T>, value: T, browser: boolean = typeof window !== 'undefined'): void {
  if (browser && last.value === undefined) last.value = value
}

/**
 * Reads with `read`. In the browser, a read that fails because the connection dropped returns the last good answer instead of throwing,
 * so a page that is already on screen is not swapped for the offline error screen when a flapping link makes a refresh fail.
 * Nothing earlier to fall back on, or a failure that is not the connection, still throws. `browser` and `offline` are injectable for tests.
 */
export async function readKeepingLast<T>(
  read: () => Promise<T>,
  last: LastGood<T>,
  browser: boolean = typeof window !== 'undefined',
  offline: (error: unknown) => boolean = looksOffline,
): Promise<T> {
  const ticket = (last.issued = (last.issued ?? 0) + 1)
  try {
    const value = await read()
    if (browser && ticket >= (last.stored ?? 0)) {
      last.value = value
      last.stored = ticket
    }
    return value
  } catch (error) {
    if (browser && last.value !== undefined && offline(error)) return last.value
    throw error
  }
}
