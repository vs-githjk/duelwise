import { looksOffline } from '../components/ErrorBoundary'

/** The last good answer of one read, kept in the browser tab only. */
export interface LastGood<T> {
  value: T | undefined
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
  try {
    const value = await read()
    if (browser) last.value = value
    return value
  } catch (error) {
    if (browser && last.value !== undefined && offline(error)) return last.value
    throw error
  }
}
