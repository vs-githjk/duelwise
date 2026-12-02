/** Rows every leaderboard column is ruled to, so the four boards are the same height: the longest list, at least three lines. A column still in training has no list. */
export function ruledRows(columns: ReadonlyArray<{ rows: readonly unknown[]; practice: boolean }>): number {
  return Math.max(3, ...columns.filter((c) => !c.practice).map((c) => c.rows.length))
}

/** Spare ruled lines under a column's own rows (and its "N more" line), so it reaches the shared height. Never negative. */
export function spareLines(lines: number, rows: number, more: number): number {
  return Math.max(0, lines - rows - (more > 0 ? 1 : 0))
}
