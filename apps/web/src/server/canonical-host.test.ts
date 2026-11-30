import { expect, test } from 'bun:test'
import { canonicalRedirect, devPathBlocked, trailingSlashRedirect } from './canonical-host'

const url = (host: string, path = '/') => ({ host, url: `https://${host}${path}`, method: 'GET' })

test('the duplicate Vercel address sends a page to the same path and query on duelwise.app', () => {
  expect(canonicalRedirect(url('duelwise.vercel.app', '/play/glasscut?ref=x&utm_source=y'))).toBe('https://duelwise.app/play/glasscut?ref=x&utm_source=y')
  expect(canonicalRedirect(url('duelwise.vercel.app'))).toBe('https://duelwise.app/')
  expect(canonicalRedirect(url('DUELWISE.vercel.app:443', '/ai'))).toBe('https://duelwise.app/ai')
})

test('the real host, localhost and other deployment hosts are left alone', () => {
  for (const h of ['duelwise.app', 'localhost:3693', '127.0.0.1:3000', 'duelwise-git-feature-abc.vercel.app', 'duelwise-3hf8s7.vercel.app', 'www.duelwise.app']) {
    expect(canonicalRedirect(url(h, '/play')), h).toBeNull()
  }
})

test('only page loads move: API calls, files and non-GET requests stay put', () => {
  expect(canonicalRedirect(url('duelwise.vercel.app', '/api/auth/session'))).toBeNull()
  expect(canonicalRedirect(url('duelwise.vercel.app', '/sw.js'))).toBeNull()
  expect(canonicalRedirect(url('duelwise.vercel.app', '/assets/app-abc.js'))).toBeNull()
  expect(canonicalRedirect(url('duelwise.vercel.app', '/_serverFn/abc'))).toBeNull()
  expect(canonicalRedirect({ ...url('duelwise.vercel.app', '/play'), method: 'POST' })).toBeNull()
  expect(canonicalRedirect({ ...url('duelwise.vercel.app', '/play'), method: 'HEAD' })).toBe('https://duelwise.app/play')
})

test('path exclusions ignore case, as the router does', () => {
  expect(canonicalRedirect(url('duelwise.vercel.app', '/API/ping'))).toBeNull()
  expect(canonicalRedirect(url('duelwise.vercel.app', '/Assets/x'))).toBeNull()
})

test('a trailing slash on a page path answers with a permanent redirect to the bare path, keeping the query', () => {
  expect(trailingSlashRedirect({ url: 'https://duelwise.app/play/?ref=x', method: 'GET' })).toBe('/play?ref=x')
  expect(trailingSlashRedirect({ url: 'https://duelwise.app/play/glasscut/', method: 'HEAD' })).toBe('/play/glasscut')
  expect(trailingSlashRedirect({ url: 'https://duelwise.app/', method: 'GET' })).toBeNull()
  expect(trailingSlashRedirect({ url: 'https://duelwise.app/play', method: 'GET' })).toBeNull()
  expect(trailingSlashRedirect({ url: 'https://duelwise.app/play/', method: 'POST' })).toBeNull()
  expect(trailingSlashRedirect({ url: 'https://duelwise.app/api/finish/', method: 'GET' })).toBeNull()
})

test('the trailing slash redirect is always an absolute same-origin address, never protocol-relative or a loop', () => {
  const to = (path: string) => trailingSlashRedirect({ url: `https://duelwise.app${path}`, method: 'GET' })
  expect(to('//evil.com/')).toBeNull()
  expect(to('/\\evil.com/')).toBeNull()
  expect(to('///')).toBeNull()
  expect(to('///?a=1')).toBeNull()
  expect(to('/play//')).toBe('/play')
  expect(to('/play/?ref=x')).toBe('/play?ref=x')
  expect(to('/icons/icon-512.png/')).toBeNull()
  for (const p of ['/play//', '/a/b/']) expect(to(p)).toMatch(/^\/[^/\\]/)
})

test('the Location is relative: a forwarded or untrusted host never reaches a cacheable redirect', () => {
  expect(trailingSlashRedirect({ url: 'https://attacker.example/play/?x=1', method: 'GET' })).toBe('/play?x=1')
})

test('a percent-encoded dot counts as a dot, and trailing slashes are trimmed before the file check, in both helpers', () => {
  expect(trailingSlashRedirect({ url: 'https://duelwise.app/icons/icon-512%2Epng/', method: 'GET' })).toBeNull()
  expect(trailingSlashRedirect({ url: 'https://duelwise.app/icons/icon-512%2epng/', method: 'GET' })).toBeNull()
  expect(canonicalRedirect(url('duelwise.vercel.app', '/icons/icon-512.png/'))).toBeNull()
  expect(canonicalRedirect(url('duelwise.vercel.app', '/icons/icon-512%2Epng'))).toBeNull()
  expect(canonicalRedirect(url('duelwise.vercel.app', '/icons/icon-512%2epng/'))).toBeNull()
  expect(canonicalRedirect(url('duelwise.vercel.app', '/play/glasscut/'))).toBe('https://duelwise.app/play/glasscut/')
})

test('in production /dev and everything under it is a real 404; in dev and e2e the dev views stay open', () => {
  for (const p of ['/dev', '/dev/', '/dev/puck-vectors', '/dev/result?rec=1', '/DEV/report', '/dev/a/b']) {
    expect(devPathBlocked({ url: `https://duelwise.app${p}`, dev: false }), p).toBe(true)
    expect(devPathBlocked({ url: `http://localhost:3693${p}`, dev: true }), p).toBe(false)
  }
})

test('only the dev segment is blocked, other paths that start with the same letters are not', () => {
  for (const p of ['/', '/devices', '/dev.json', '/play/dev', '/developers', '/api/dev']) expect(devPathBlocked({ url: `https://duelwise.app${p}`, dev: false }), p).toBe(false)
})

test('a percent-encoded /dev is blocked the same way, and an undecodable path is blocked too', () => {
  for (const p of ['/%64ev/report', '/%64EV', '/de%76/x', '/%44ev/', '/dev%2Freport', '/%2564ev/x']) {
    // '/%2564ev' decodes once to '/%64ev', which is not /dev: the router decodes once too, so it is a different page.
    expect(devPathBlocked({ url: `https://duelwise.app${p}`, dev: false }), p).toBe(p !== '/%2564ev/x')
  }
  expect(devPathBlocked({ url: 'https://duelwise.app/%E0%A4%A/x', dev: false })).toBe(true)
  expect(devPathBlocked({ url: 'http://localhost:3693/%64ev/report', dev: true })).toBe(false)
  for (const p of ['/%64evices', '/pla%79/dev']) expect(devPathBlocked({ url: `https://duelwise.app${p}`, dev: false }), p).toBe(false)
})
