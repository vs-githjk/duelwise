import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

// The browser proof is practice.spec.ts; this pins the cause: the header badge and the opponent context follow the session's Practice (the slow-start tap), not only the saved pick.
test('the Practice badge and the opponent context also follow "Play Practice instead", and the saved pick is not changed by it', () => {
  const src = readFileSync(new URL('./GameShell.tsx', import.meta.url), 'utf8')
  // ...and only for this page's own game, so a previous game's choice never marks the next page.
  expect(src).toContain("slow.phase === 'chosen' && slow.game === game")
  expect(src).toContain('<SlowStart game={game} />')
  // A hook is never called behind || or ?: (it broke the hook order once).
  expect(src).not.toMatch(/\|\| use[A-Z]\w*\(/)
  expect(src).toMatch(/practice: level !== undefined && practicePick/)
  expect(src).toMatch(/\{level && practicePick \? <PracticeBadge \/> : null\}/)
  const slow = readFileSync(new URL('../lib/slow-start.ts', import.meta.url), 'utf8')
  expect(slow).not.toContain('setPractice')
})
