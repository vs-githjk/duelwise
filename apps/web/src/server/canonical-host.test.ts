import { expect, test } from 'bun:test'
import { canonicalRedirect } from './canonical-host'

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
