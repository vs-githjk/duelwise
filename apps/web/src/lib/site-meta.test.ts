import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { canonicalUrl, noindexHead, pageHead, shareMeta } from './site-meta'

const web = join(import.meta.dir, '../..')
const og = readFileSync(join(web, 'scripts/generate-og.ts'), 'utf8')
const readme = readFileSync(join(web, '../../README.md'), 'utf8')

// The link-preview image is a picture, so a count baked into it goes stale with every new game (decisions.md, Nov 3: count-free by the tenth game).
test('the link-preview image and its alt text carry no game count', () => {
  expect(og).not.toMatch(/gameCountWord/)
  expect(og).not.toMatch(/\b(Six|Seven|Eight|Nine|Ten|Eleven|Twelve) games/)
  expect(readme.split('\n')[2]).not.toMatch(/\b(Six|Seven|Eight|Nine|Ten) games/)
  const alt = shareMeta().find((m) => m.property === 'og:image:alt')!.content!
  expect(alt).not.toMatch(/\b(\d+|Six|Seven|Eight|Nine|Ten) games/)
})

test('a changed image gets a new address so chat apps drop their cached preview', () => {
  expect(shareMeta().find((m) => m.property === 'og:image')!.content).toBe('https://duelwise.app/og/duelwise-og.png?v=5')
})

test('canonicalUrl is the clean public address: no query, no hash, no trailing slash', () => {
  expect(canonicalUrl('/')).toBe('https://duelwise.app')
  expect(canonicalUrl('/play/glasscut')).toBe('https://duelwise.app/play/glasscut')
  expect(canonicalUrl('/play/glasscut/?utm_source=x&ref=y#top')).toBe('https://duelwise.app/play/glasscut')
  expect(canonicalUrl('/ai?ref=1')).toBe('https://duelwise.app/ai')
})

test('pageHead keeps title, description, og and twitter in step and adds canonical and og:url', () => {
  const h = pageHead({ path: '/play/glasscut', title: 'Glasscut: Air Hockey | Duelwise', description: 'A description of the game.' })
  const get = (k: string) => h.meta.find((m) => m.name === k || m.property === k)?.content
  expect(h.meta.find((m) => 'title' in m)).toEqual({ title: 'Glasscut: Air Hockey | Duelwise' })
  expect(get('description')).toBe('A description of the game.')
  expect(get('og:title')).toBe('Glasscut: Air Hockey | Duelwise')
  expect(get('og:description')).toBe('A description of the game.')
  expect(get('twitter:title')).toBe('Glasscut: Air Hockey | Duelwise')
  expect(get('twitter:description')).toBe('A description of the game.')
  expect(get('og:url')).toBe('https://duelwise.app/play/glasscut')
  expect(h.links).toEqual([{ rel: 'canonical', href: 'https://duelwise.app/play/glasscut' }])
  expect(get('robots')).toBeUndefined()
})

test('noindexHead marks a page noindex and gives it no canonical', () => {
  const h = noindexHead('Sign in | Duelwise')
  expect(h.meta).toContainEqual({ name: 'robots', content: 'noindex' })
  expect(h.meta).toContainEqual({ title: 'Sign in | Duelwise' })
  expect(h.links).toEqual([])
})
