// Crawls a running Duelwise server the way a search engine would (no JavaScript) and checks every sitemap page.
// Usage: bun scripts/seo-check.ts [baseUrl] [--prod]   (--prod: the server is a production build, so the duplicate-host redirect must work)   (default http://localhost:<this worktree's port>)
// Checks per page: 200, exactly one H1, a unique title and description, one clean self-referencing canonical,
// JSON-LD that parses (WebSite and Organization on home, VideoGame on a game page), no noindex, a Games link
// row to all ten game pages in the footer, and 150 or more words on every game page. Then: private pages are
// noindex, a tracking query collapses to the clean canonical, the sitemap and robots answer, and the duplicate host redirects.
import { PRODUCT } from '@duelwise/core/src/product'
import { webPort } from '../port.ts'

const args = process.argv.slice(2)
const PROD = args.includes('--prod')
const base = (args.find((a) => !a.startsWith('--')) ?? `http://localhost:${webPort()}`).replace(/\/$/, '')
const ORIGIN = 'https://duelwise.app'
const HEADERS = { 'x-dw-test': '1' }
const slugs = Object.values(PRODUCT.games).map((g) => g.slug)

let failures = 0
const fail = (where: string, msg: string) => {
  failures++
  console.log(`FAIL ${where}: ${msg}`)
}
const get = (path: string, init: RequestInit = {}) => fetch(base + path, { ...init, headers: { ...HEADERS, ...(init.headers as Record<string, string> | undefined) }, redirect: 'manual' })
const words = (html: string) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter((w) => /\w/.test(w)).length
const one = (re: RegExp, html: string) => re.exec(html)?.[1]
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')

const sm = await get('/sitemap.xml')
const smText = await sm.text()
if (sm.status !== 200) fail('/sitemap.xml', `status ${sm.status}`)
if (!/xml/.test(sm.headers.get('content-type') ?? '')) fail('/sitemap.xml', `content-type ${sm.headers.get('content-type')}`)
const paths = [...smText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname)
if (paths.length < 35) fail('/sitemap.xml', `only ${paths.length} urls`)
if (!/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(smText)) fail('/sitemap.xml', 'no lastmod')

const titles = new Map<string, string>()
const descs = new Map<string, string>()
const rows: string[] = []
for (const path of paths) {
  const before = failures
  const res = await get(path)
  const html = await res.text()
  if (res.status !== 200) {
    fail(path, `status ${res.status}`)
    continue
  }
  const h1s = html.match(/<h1[\s>]/g)?.length ?? 0
  if (h1s !== 1) fail(path, `${h1s} H1s`)
  const title = decode(one(/<title>([\s\S]*?)<\/title>/, html) ?? '')
  const desc = decode(one(/<meta name="description" content="([^"]*)"/, html) ?? '')
  if (!title) fail(path, 'no title')
  else if (title.length > 60) fail(path, `title is ${title.length} characters`)
  if (titles.has(title)) fail(path, `title repeats ${titles.get(title)}`)
  titles.set(title, path)
  if (desc.length < 120 || desc.length > 155) fail(path, `description is ${desc.length} characters`)
  if (descs.has(desc)) fail(path, `description repeats ${descs.get(desc)}`)
  descs.set(desc, path)
  const canon = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1])
  const want = ORIGIN + (path === '/' ? '' : path)
  if (canon.length !== 1 || canon[0] !== want) fail(path, `canonical ${JSON.stringify(canon)} want ${want}`)
  const ogUrl = one(/<meta property="og:url" content="([^"]*)"/, html)
  if (ogUrl !== want) fail(path, `og:url ${ogUrl}`)
  for (const k of ['og:title', 'og:description', 'twitter:title', 'twitter:description']) {
    const v = decode(one(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)"`), html) ?? '')
    if (v !== (k.endsWith('title') ? title : desc)) fail(path, `${k} out of step`)
  }
  if (/<meta name="robots"/.test(html)) fail(path, 'has a robots meta but is in the sitemap')
  const types: string[] = []
  for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      types.push(JSON.parse(decode(m[1]!))['@type'])
    } catch {
      fail(path, 'JSON-LD does not parse')
    }
  }
  if (path === '/' && !(types.includes('WebSite') && types.includes('Organization'))) fail(path, `home JSON-LD is ${types}`)
  if (path.startsWith('/play/') && !types.includes('VideoGame')) fail(path, `game JSON-LD is ${types}`)
  const footerLinks = slugs.filter((s) => html.includes(`href="/play/${s}"`))
  if (footerLinks.length !== slugs.length) fail(path, `only ${footerLinks.length} game links in the served HTML`)
  const w = words(html)
  if (path.startsWith('/play/') && w < 150) fail(path, `${w} words`)
  rows.push(`${failures === before ? 'ok  ' : 'FAIL'} ${path.padEnd(32)} h1=${h1s} words=${String(w).padStart(5)} jsonld=[${types.join(',')}]`)
}
console.log(rows.join('\n'))

// Private pages: noindex when they answer with a page.
const PRIVATE = ['/signin', '/settings', '/friends', '/f', '/f/ABCDEF', '/c/chess/easy'] // /owner answers 404 to a guest by design, so it is not listed
for (const p of PRIVATE) {
  const res = await get(p)
  const html = await res.text()
  if (res.status >= 300 && res.status < 400) continue
  if (res.status === 404) {
    fail(p, 'status 404: a private page that should answer must carry noindex in its HTML')
    continue
  }
  if (!/<meta name="robots" content="noindex/.test(html)) fail(p, `status ${res.status} and no noindex`)
  else console.log(`ok   ${p.padEnd(32)} noindex`)
}

// A tracking query collapses to the clean canonical.
for (const p of ['/play/chess?utm_source=x&ref=y', '/?utm_campaign=z', '/ai?ref=a']) {
  const html = await (await get(p)).text()
  const c = one(/<link rel="canonical" href="([^"]*)"/, html)
  const want = ORIGIN + p.split('?')[0]!.replace(/^\/$/, '')
  if (c !== want) fail(p, `canonical ${c} want ${want}`)
  else console.log(`ok   ${p.padEnd(32)} canonical ${c}`)
}

const robots = await (await get('/robots.txt')).text()
if (!robots.includes(`Sitemap: ${ORIGIN}/sitemap.xml`)) fail('/robots.txt', 'does not point at the sitemap')

// The duplicate host forwards page loads to the public address. Against production, ask the real duplicate host (Vercel's edge answers 421 to a faked Host header); locally, fake the Host header (the server must be a production build: Vite's dev server refuses unknown hosts).
const dup = PROD
  ? await fetch('https://duelwise.vercel.app/play/glasscut?ref=x', { headers: HEADERS, redirect: 'manual' })
  : await get('/play/glasscut?ref=x', { headers: { host: 'duelwise.vercel.app' } })
if (dup.status === 301) {
  if (dup.headers.get('location') !== `${ORIGIN}/play/glasscut?ref=x`) fail('duplicate host', `location ${dup.headers.get('location')}`)
  else console.log('ok   duplicate host            301 to the public address')
} else if (PROD) fail('duplicate host', `status ${dup.status}, wanted 301`)
else console.log(`note duplicate host            status ${dup.status} (skipped: not run with --prod)`)

console.log(failures === 0 ? `\nSEO CHECK PASSED (${paths.length} pages)` : `\nSEO CHECK FAILED (${failures} problems)`)
process.exit(failures === 0 ? 0 : 1)
