import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PRODUCT } from '@duelwise/core/src/product'
import { sitemapXml } from './sitemap'
import { indexablePaths, isNoindexPath } from './seo-copy'

const PUBLIC = join(import.meta.dir, '../../public')
const robots = readFileSync(join(PUBLIC, 'robots.txt'), 'utf8')
const xml = sitemapXml('2026-11-28')

test('the sitemap lists every public page with a lastmod, built from PRODUCT', () => {
  for (const { slug } of Object.values(PRODUCT.games)) {
    for (const section of ['play', 'agents', 'leaderboard']) {
      expect(xml).toContain(`<loc>https://duelwise.app/${section}/${slug}</loc>`)
    }
  }
  for (const p of ['', '/play', '/ai', '/privacy', '/terms']) expect(xml).toContain(`<loc>https://duelwise.app${p}</loc>`)
  expect(xml.match(/<url>/g)!.length).toBe(indexablePaths().length)
  expect(xml.match(/<lastmod>2026-11-28<\/lastmod>/g)!.length).toBe(indexablePaths().length)
  expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
})

test('the sitemap never lists a noindex, API or private page', () => {
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname)
  for (const p of locs) expect(isNoindexPath(p), p).toBe(false)
})

test('there is no static sitemap file to shadow the generated one', () => {
  expect(() => readFileSync(join(PUBLIC, 'sitemap.xml'))).toThrow()
})

test('robots.txt points at the sitemap and keeps private pages out', () => {
  expect(robots).toContain('Sitemap: https://duelwise.app/sitemap.xml')
  for (const path of ['/api/', '/dev/', '/owner']) expect(robots).toContain(`Disallow: ${path}`)
})
