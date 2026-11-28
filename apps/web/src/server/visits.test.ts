import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { PGlite } from '@electric-sql/pglite'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { sql } from 'drizzle-orm'
import { migrateDb } from '../db/migrate'
import * as schema from '../db/schema'
import { cleanPath, isBot, recordVisit, sourceOf } from './visits'

const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

describe('sourceOf', () => {
  test('a tagged link wins over the referrer, so a friend link opened from Pinterest counts as the friend', () => {
    expect(sourceOf({ referrer: 'https://www.pinterest.com/', utmSource: 'friend-Sam', utmCampaign: 'Glasscut Clip' })).toEqual({ source: 'friend-sam', campaign: 'glasscut-clip' })
  })
  test('known referrers fold to one name; others keep their host; none is direct; the site itself is not an arrival', () => {
    expect(sourceOf({ referrer: 'https://www.google.co.uk/' })?.source).toBe('google')
    expect(sourceOf({ referrer: 'https://pin.it/abc' })?.source).toBe('pinterest')
    expect(sourceOf({ referrer: 'https://in.pinterest.com/pin/1' })?.source).toBe('pinterest')
    expect(sourceOf({ referrer: 'https://t.co/x' })?.source).toBe('x')
    expect(sourceOf({ referrer: 'https://www.example.org/post' })?.source).toBe('example.org')
    expect(sourceOf({})?.source).toBe('direct')
    expect(sourceOf({ referrer: 'https://duelwise.app/play' })).toBeNull()
  })
  test('hostile or junk tags and referrers are dropped, never stored as written', () => {
    expect(sourceOf({ utmSource: '<script>alert(1)</script>' })?.source).toBe('direct')
    expect(sourceOf({ utmSource: 'x'.repeat(41) })?.source).toBe('direct')
    expect(sourceOf({ referrer: 'javascript:alert(1)' })?.source).toBe('direct')
    expect(sourceOf({ referrer: 42 })?.source).toBe('direct')
  })
})

test('cleanPath keeps a game page and only the first part of anything else, so no report id or invite code is ever stored', () => {
  expect(cleanPath('/play/glasscut?utm_source=x#y')).toBe('/play/glasscut')
  expect(cleanPath('/leaderboard/chess')).toBe('/leaderboard/chess')
  expect(cleanPath('/report/0b9c6a1e-3f2d-4c55-9a1b-2b7d8e9f0a11')).toBe('/report')
  expect(cleanPath('/f/ABCDEF')).toBe('/f')
  expect(cleanPath('/play/not-a-game')).toBe('/play')
  expect(cleanPath('/')).toBe('/')
  expect(cleanPath('https://evil.example/')).toBeNull()
  expect(cleanPath('/<b>')).toBeNull()
})

test('nothing that can name a person is kept: IP referrers, player codes in tags, oversized tags', () => {
  expect(sourceOf({ referrer: 'http://192.168.1.20/page' })?.source).toBe('other')
  expect(sourceOf({ referrer: 'http://[2001:db8::1]/' })?.source).toBe('other')
  expect(sourceOf({ utmSource: 'pl_0a1b2c3d' })?.source).toBe('direct')
  expect(sourceOf({ utmSource: 'pinterest', utmCampaign: 'for-pl_0a1b2c3d' })).toEqual({ source: 'pinterest', campaign: null })
  expect(sourceOf({ utmSource: ' '.repeat(100000) + 'a' })?.source).toBe('direct')
})

test('search engines match on their own hosts only: Gmail and look-alike sites are not search', () => {
  expect(sourceOf({ referrer: 'https://mail.google.com/' })?.source).toBe('mail.google.com')
  expect(sourceOf({ referrer: 'https://google.example.org/' })?.source).toBe('google.example.org')
  expect(sourceOf({ referrer: 'https://www.google.com/' })?.source).toBe('google')
  expect(sourceOf({ referrer: 'https://www.google.com.au/' })?.source).toBe('google')
  expect(sourceOf({ referrer: 'https://pinterest.evil.example/' })?.source).toBe('pinterest.evil.example')
  expect(sourceOf({ referrer: 'https://uk.pinterest.co.uk/' })?.source).toBe('pinterest')
  expect(sourceOf({ referrer: 'https://www.google.cat/' })?.source).toBe('google')
  expect(sourceOf({ referrer: 'https://www.google.com./' })?.source).toBe('google')
  expect(sourceOf({ referrer: 'https://duelwise.app./play' })).toBeNull()
})

test('isBot catches crawlers, previews and headless browsers, not real phones or desktops', () => {
  for (const ua of ['Googlebot/2.1', 'Pinterestbot/1.0', 'facebookexternalhit/1.1', 'Mozilla/5.0 HeadlessChrome/131.0', 'curl/8.4', '', undefined]) expect(isBot(ua)).toBe(true)
  for (const ua of [CHROME, IPHONE]) expect(isBot(ua)).toBe(false)
})

describe('recordVisit', () => {
  let client: PGlite
  let db: PgliteDatabase<typeof schema>
  beforeAll(async () => {
    client = new PGlite()
    db = drizzle(client, { schema })
    await migrateDb(db)
  })
  afterAll(() => client.close())
  beforeEach(async () => {
    await db.execute(sql`truncate table telemetry_event`)
  })
  const rows = async () => (await client.query<{ kind: string; level: string; persona: string; reason: string; device: string; player_ref: string; opted_out: boolean }>('select kind, level, persona, reason, device, player_ref, opted_out from telemetry_event')).rows

  test('one visit is one count-only row: source, tag, first page and device class, no player', async () => {
    expect(await recordVisit(db, { referrer: 'https://www.pinterest.com/', path: '/play/glasscut', utmCampaign: 'clip-1' }, { userAgent: IPHONE, isTest: false })).toBe(true)
    expect(await rows()).toEqual([{ kind: 'site_visit', level: 'pinterest', persona: 'clip-1', reason: '/play/glasscut', device: 'phone', player_ref: 'visit', opted_out: true }])
  })
  test('a crafted source name is stored as plain text and read back as plain text', async () => {
    expect(await recordVisit(db, { utmSource: '__proto__', path: '/' }, { userAgent: CHROME, isTest: false })).toBe(true)
    expect((await rows())[0]!.level).toBe('__proto__')
  })
  test('bots, automated tests, page changes inside the site and bad paths write nothing', async () => {
    expect(await recordVisit(db, { path: '/' }, { userAgent: 'Googlebot/2.1', isTest: false })).toBe(false)
    expect(await recordVisit(db, { path: '/' }, { userAgent: CHROME, isTest: true })).toBe(false)
    expect(await recordVisit(db, { referrer: 'https://duelwise.app/', path: '/play' }, { userAgent: CHROME, isTest: false })).toBe(false)
    expect(await recordVisit(db, { path: 'not-a-path' }, { userAgent: CHROME, isTest: false })).toBe(false)
    expect(await rows()).toEqual([])
  })
})
