import type { OpponentRecord } from '../server/board'

export interface LossReader {
  /** The last answer without asking: null until one arrives, or when Sable has no counted match in the window. */
  peek(): number | null
  /** One shared read: every caller that asks while it runs waits for the same answer, and a later one reuses it while it is fresh. */
  read(): Promise<number | null>
}

/** Sable's losses to people over the window, read through `fetchRows` and kept for `freshMs`. */
export function makeLossReader(fetchRows: () => Promise<OpponentRecord[]>, now: () => number = Date.now, freshMs = 60_000): LossReader {
  let losses: number | null = null
  let askedAt = Number.NEGATIVE_INFINITY
  let inflight: Promise<number | null> | null = null
  return {
    peek: () => losses,
    read() {
      if (inflight) return inflight
      if (now() - askedAt < freshMs) return Promise.resolve(losses)
      inflight = fetchRows()
        .then((rows) => {
          askedAt = now()
          const r = rows.find((x) => x.level === 'champion')
          // No counted match in the window (a quiet month) clears the number: an old count must not be quoted as this month's.
          losses = r && r.wins + r.losses > 0 ? r.losses : null
          return losses
        })
        .catch(() => {
          // A failed read must not quote an old count: clear to the neutral wording, and try again on the next ask.
          losses = null
          return null
        })
        .finally(() => {
          inflight = null
        })
      return inflight
    },
  }
}
