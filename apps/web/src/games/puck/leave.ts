import type { Upload } from '../../lib/match-recorder'

/** The slice of the match recorder that leaving a match needs (so a test can hand in a fake). */
export interface LeaveRecorder {
  /** True while a counted match is live on the server. */
  counted: boolean
  reach(tick: number): void
  resign(tick?: number): Promise<void>
}

/**
 * Leaving a rated Glasscut match (Change level, Restart, back to the setup screen) gives it up now: the server scores the loss on the spot instead of
 * after the abandon sweep, and the page can show the rating change. A Practice match, a fixed-seed match and one that already finished have nothing to
 * resign, so this does nothing for them. Returns whether a resignation was sent.
 */
export async function resignRated(rec: LeaveRecorder, rated: boolean, ended: boolean, frame: number): Promise<boolean> {
  if (!rated || ended || !rec.counted) return false
  rec.reach(frame)
  await rec.resign(frame)
  return true
}

/** The setup-screen line after a rated match was given up: it counted as a loss, and the rating moved. Null when nothing was resigned or nothing was charged. */
export function leftRatedLine(upload: Upload): string | null {
  if (upload.status !== 'counted' || upload.unplayed || upload.loggedWin) return null
  const move = upload.elo ? ` Your rating went from ${Math.round(upload.elo.before)} to ${Math.round(upload.elo.after)}.` : ''
  return `You left a rated match, so it counted as a loss.${move}`
}

