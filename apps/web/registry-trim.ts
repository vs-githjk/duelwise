/**
 * The browser's copy of a registry file (A9): each level's `people` block keeps only what a level card needs, the band, the calibrated score
 * and the verdict. The full block (the test players' numbers and descriptions) stays in the file for the server and the tests. See vite.config.ts.
 */
export function trimRegistryPeople(json: string): string {
  const reg = JSON.parse(json) as { measured?: Record<string, { commit?: string; people?: { band: unknown; calibrated: number; verdict: string } }>; versions?: Array<{ sha256?: Record<string, string> }> }
  // The model file hashes and the build commit are read by the server and the tests, never by a page; the fields stay (the schema needs them), empty.
  for (const v of reg.versions ?? []) for (const k of Object.keys(v.sha256 ?? {})) v.sha256![k] = ''
  for (const m of Object.values(reg.measured ?? {})) {
    if (m.commit) m.commit = '-'
    if (m.people) m.people = { band: m.people.band, calibrated: Math.round(m.people.calibrated * 1000) / 1000, verdict: m.people.verdict }
  }
  return JSON.stringify(reg)
}
