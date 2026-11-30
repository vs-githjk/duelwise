import { createMiddleware } from '@tanstack/react-start'
import { SITE_ORIGIN } from '../lib/site-meta'

/** The old project address. It answers 200 with the same pages as the real site, so it must forward to the one public address. */
const DUPLICATE_HOSTS = new Set(['duelwise.vercel.app'])

/** True when the last segment of the path, after trailing slashes are trimmed, has a dot (a file); a percent-encoded dot (%2e, any case) counts as a dot. */
function hasFileExtension(path: string): boolean {
  const last = path.replace(/\/+$/, '').split('/').pop() ?? ''
  return last.includes('.') || /%2e/i.test(last)
}

/**
 * Where a page request to the duplicate host should go (same path and query on the public origin), or null to serve it as usual.
 * Only the exact duplicate host moves: localhost, test runs, preview deployments and every other host are left alone.
 * Only page loads move (GET or HEAD); API calls, server functions and files are not pages and keep answering.
 */
export function canonicalRedirect(req: { host: string | null; url: string; method: string }): string | null {
  const host = (req.host ?? '').toLowerCase().replace(/:\d+$/, '')
  if (!DUPLICATE_HOSTS.has(host)) return null
  if (req.method !== 'GET' && req.method !== 'HEAD') return null
  let u: URL
  try {
    u = new URL(req.url)
  } catch {
    return null
  }
  const path = u.pathname.toLowerCase()
  if (path.startsWith('/api/') || path.startsWith('/_') || path.startsWith('/assets/') || hasFileExtension(path)) return null
  return `${SITE_ORIGIN}${u.pathname}${u.search}`
}

/**
 * Where a page path with a trailing slash should go (the same path without it, query kept), or null. The router would answer these with a temporary 307;
 * a permanent 308 tells search engines the bare path is the page. API calls, server functions and files are left to the router.
 */
export function trailingSlashRedirect(req: { url: string; method: string }): string | null {
  if (req.method !== 'GET' && req.method !== 'HEAD') return null
  let u: URL
  try {
    u = new URL(req.url)
  } catch {
    return null
  }
  // Only a path that starts with exactly one slash is a page path; '//host/' style paths are left to the router.
  if (!u.pathname.endsWith('/') || u.pathname.length < 2 || u.pathname.startsWith('//')) return null
  const lower = u.pathname.toLowerCase()
  if (lower.startsWith('/api/') || lower.startsWith('/_') || lower.startsWith('/assets/')) return null
  // The target is rebuilt from the parsed address: one leading slash, no trailing slashes, same origin, so it can never be protocol-relative.
  if (hasFileExtension(u.pathname)) return null
  // Relative on purpose: the address in a cacheable 308 never comes from the request's host.
  return `${u.pathname.replace(/\/+$/, '') || '/'}${u.search}`
}

/**
 * True for /dev and everything under it when dev views are off (a production build). The dev views are not bundled there, so the page would
 * be an empty shell that answers 200 while showing not-found. Only the exact segment counts: /devices or /dev.json are other paths.
 */
export function devPathBlocked(req: { url: string; dev: boolean }): boolean {
  if (req.dev) return false
  let u: URL
  try {
    u = new URL(req.url)
  } catch {
    return false
  }
  // The router reads the path percent-decoded, so '/%64ev/report' is /dev/report. A path that cannot be decoded is not a page anyone asked for: blocked.
  let decoded: string
  try {
    decoded = decodeURIComponent(u.pathname)
  } catch {
    return true
  }
  const lower = decoded.toLowerCase().replace(/\/+$/, '')
  return lower === '/dev' || lower.startsWith('/dev/')
}

/** Registered in start.ts: a permanent redirect for the duplicate host, before any page work. */
export const canonicalHostMiddleware = /* @__PURE__ */ createMiddleware({ type: 'request' }).server(({ request, next }) => {
  if (devPathBlocked({ url: request.url, dev: import.meta.env.DEV })) {
    return new Response('<!doctype html><title>Not found</title><h1>Not found</h1>', { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
  }
  const to = canonicalRedirect({ host: request.headers.get('x-forwarded-host') ?? request.headers.get('host'), url: request.url, method: request.method })
  if (to) return new Response(null, { status: 301, headers: { location: to, 'cache-control': 'public, max-age=3600' } })
  const bare = trailingSlashRedirect({ url: request.url, method: request.method })
  if (bare) return new Response(null, { status: 308, headers: { location: bare, 'cache-control': 'public, max-age=3600' } })
  return next()
})
