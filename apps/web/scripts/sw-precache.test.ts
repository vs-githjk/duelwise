import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { buildPrecacheList, renderServiceWorker, writeServiceWorker } from './sw-precache'

const dirs: string[] = []
function site(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'duelwise-sw-'))
  dirs.push(dir)
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), body)
  }
  return dir
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))

const BUILD = {
  'assets/index-abc123.js': 'a',
  'assets/index-abc123.css': 'b',
  'assets/ort-wasm-simd-threaded-1f2e.wasm': 'w',
  'assets/ort-wasm-simd-threaded-1f2e.mjs': 'm',
  'assets/fighter/hero.glb': 'g',
  'fonts/geist-latin.woff2': 'f',
  'fonts/OFL-Geist.txt': 'license',
  'icons/icon-192.png': 'i',
  'personas/pip.svg': 's',
  'agents/four/v1/easy.onnx': 'o',
  'agents/chess/v1/value.bin': 'o2',
  'manifest.webmanifest': '{}',
  'sw.js': 'old worker',
  'assets/index-abc123.js.map': 'map',
}

describe('buildPrecacheList', () => {
  test('lists the built files as URLs, required before optional, without the worker or source maps', () => {
    const list = buildPrecacheList(site(BUILD), ['/', '/play'])
    expect(list.required).toEqual([
      '/assets/index-abc123.css',
      '/assets/index-abc123.js',
      '/assets/ort-wasm-simd-threaded-1f2e.mjs',
      '/assets/ort-wasm-simd-threaded-1f2e.wasm',
      '/fonts/geist-latin.woff2',
      '/icons/icon-192.png',
      '/manifest.webmanifest',
      '/personas/pip.svg',
    ])
    expect(list.optional).toEqual(['/agents/chess/v1/value.bin', '/agents/four/v1/easy.onnx', '/assets/fighter/hero.glb', '/fonts/OFL-Geist.txt'])
    expect(list.pages).toEqual(['/', '/play'])
    const all = [...list.required, ...list.optional]
    expect(all).not.toContain('/sw.js')
    expect(all.some((u) => u.endsWith('.map'))).toBe(false)
  })

  test('every ONNX model and the onnxruntime wasm are in the list', () => {
    const list = buildPrecacheList(site(BUILD))
    expect([...list.required, ...list.optional].filter((u) => u.endsWith('.onnx'))).toHaveLength(1)
    expect(list.required.some((u) => u.endsWith('.wasm'))).toBe(true)
  })

  test('the version changes when a file changes and is stable otherwise', () => {
    const a = buildPrecacheList(site(BUILD)).version
    expect(buildPrecacheList(site(BUILD)).version).toBe(a)
    expect(buildPrecacheList(site({ ...BUILD, 'assets/index-abc123.js': 'changed' })).version).not.toBe(a)
    expect(buildPrecacheList(site(BUILD), ['/play']).version).not.toBe(a)
  })
})

describe('renderServiceWorker and writeServiceWorker', () => {
  const template = readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8')

  test('the real template has its placeholder and an unfilled template is refused', () => {
    expect(template).toContain('"__DUELWISE_PRECACHE__"')
    expect(() => renderServiceWorker('const x = 1', { version: 'v', required: [], optional: [], pages: [] })).toThrow()
  })

  test('writes /sw.js into the public folder with the list inside', () => {
    const dir = site(BUILD)
    const list = writeServiceWorker(dir, join(import.meta.dirname, '..', 'sw', 'sw.js'), ['/play'])
    const written = readFileSync(join(dir, 'sw.js'), 'utf8')
    expect(written).not.toContain('__DUELWISE_PRECACHE__')
    expect(written).toContain(list.version)
    expect(written).toContain('/assets/index-abc123.js')
    expect(() => new vm.Script(written)).not.toThrow()
  })
})

describe('the worker routes requests', () => {
  // Load the worker in a sandbox with a fake worker scope and read back its pure routing function.
  const source = readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8').replace('"__DUELWISE_PRECACHE__"', '{"version":"t","required":[],"optional":[],"pages":[]}')
  const sandbox: Record<string, unknown> = { self: { addEventListener() {}, location: { origin: 'https://duelwise.test' } }, URL, Response, caches: {}, fetch: () => {}, indexedDB: {} }
  vm.createContext(sandbox)
  vm.runInContext(source + '\nthis.strategyFor = strategyFor', sandbox)
  const route = (path: string, method = 'GET', mode = 'cors', origin = 'https://duelwise.test') =>
    (sandbox.strategyFor as (u: URL, m: string, mode: string, o: string) => string)(new URL(path, origin), method, mode, 'https://duelwise.test')

  test('every page goes network first through one path that never keeps what it fetched', () => {
    expect(route('/play/four-in-a-row', 'GET', 'navigate')).toBe('navigate')
    expect(route('/leaderboard/chess', 'GET', 'navigate')).toBe('navigate')
    for (const p of ['/settings', '/owner', '/signin', '/friends', '/account', '/report/abc', '/report-card/abc']) expect(route(p, 'GET', 'navigate')).toBe('navigate')
  })

  test('hashed files, models, fonts and wasm are cache first', () => {
    for (const p of ['/assets/index-abc.js', '/agents/four/v1/easy.onnx', '/fonts/geist-latin.woff2', '/_resvg/index_bg.wasm', '/personas/pip.svg', '/manifest.webmanifest']) expect(route(p)).toBe('static')
  })

  test('the page\'s own probe of a file goes to the network, never to the cache', () => {
    expect(route('/assets/index-abc.js')).toBe('static')
    expect(route('/assets/index-abc.js?dw-probe=1')).toBe('pass')
    expect(route('/sw.js?dw-probe=1')).toBe('pass')
  })

  test('server calls, uploads, other methods and other origins are left alone', () => {
    expect(route('/_serverFn/abc')).toBe('pass')
    expect(route('/api/finish', 'POST')).toBe('pass')
    expect(route('/api/finish')).toBe('pass')
    expect(route('/assets/x.js', 'POST')).toBe('pass')
    expect(route('/assets/x.js', 'GET', 'cors', 'https://cdn.example')).toBe('pass')
    expect(route('/sw.js')).toBe('pass')
  })
})

describe('the worker never mixes deploys on a page load', () => {
  const template = readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8').replace('"__DUELWISE_PRECACHE__"', '{"version":"t","required":[],"optional":[],"pages":[]}').replace('const NAV_TIMEOUT_MS = 4000', 'const NAV_TIMEOUT_MS = 30')
  const htmlOf = (entry: string) => `<!doctype html><link rel="modulepreload" href="${entry}"><script type="module" src="${entry}"></script><link rel="stylesheet" href="/assets/app-aaa.css">`
  const OLD = htmlOf('/assets/index-OLD.js')
  const NEW = htmlOf('/assets/index-NEW.js')

  /** A worker scope with fake caches. `network` is what fetch does for the page. */
  function load(opts: { pages: Record<string, string>; statics: string[]; network: () => Promise<Response> }) {
    const store = (map: Map<string, Response>) => ({
      match: async (key: string | Request) => map.get(typeof key === 'string' ? key : new URL(key.url).pathname)?.clone(),
      put: async (key: string | Request, res: Response) => void map.set(typeof key === 'string' ? key : new URL(key.url).pathname, res),
    })
    const pagesMap = new Map(Object.entries(opts.pages).map(([k, v]) => [k, new Response(v, { headers: { 'content-type': 'text/html' } })]))
    const staticMap = new Map(opts.statics.map((k) => [k, new Response('x')]))
    const sandbox: Record<string, unknown> = {
      self: { addEventListener() {}, location: { origin: 'https://duelwise.test' } }, URL, Response, indexedDB: {}, setTimeout, clearTimeout,
      caches: { open: async (name: string) => store(name.includes('pages') ? pagesMap : staticMap) },
      fetch: opts.network,
    }
    vm.createContext(sandbox)
    vm.runInContext(template + '\nthis.navigate = navigate; this.assetUrlsIn = assetUrlsIn', sandbox)
    return sandbox as { navigate: (r: Request | { url: string }) => Promise<Response>; assetUrlsIn: (h: string) => string[] }
  }
  const req = { url: 'https://duelwise.test/play/chess' }

  test('lists the scripts and styles a page names', () => {
    const w = load({ pages: {}, statics: [], network: async () => new Response('') })
    expect(w.assetUrlsIn(NEW).sort()).toEqual(['/assets/app-aaa.css', '/assets/index-NEW.js'])
    expect(w.assetUrlsIn('<p>no files</p>')).toEqual([])
  })

  test('a slow network with a saved copy from THIS deploy serves the copy', async () => {
    const w = load({ pages: { '/play/chess': OLD }, statics: ['/assets/index-OLD.js', '/assets/app-aaa.css'], network: () => new Promise(() => {}) })
    expect(await (await w.navigate(req)).text()).toBe(OLD)
  })

  test('a slow network with a saved copy from ANOTHER deploy waits for the real page instead of serving the stale one', async () => {
    const w = load({ pages: { '/play/chess': NEW }, statics: ['/assets/index-OLD.js', '/assets/app-aaa.css'], network: () => new Promise((r) => setTimeout(() => r(new Response(OLD)), 80)) })
    expect(await (await w.navigate(req)).text()).toBe(OLD)
  })

  test('offline with a stale copy shows the calm offline page, never a page whose files are missing', async () => {
    const w = load({ pages: { '/play/chess': NEW }, statics: ['/assets/index-OLD.js', '/assets/app-aaa.css'], network: async () => { throw new TypeError('Failed to fetch') } })
    expect(await (await w.navigate(req)).text()).toContain('You are offline')
  })

  test('offline with a usable copy still opens the game', async () => {
    const w = load({ pages: { '/play/chess': OLD }, statics: ['/assets/index-OLD.js', '/assets/app-aaa.css'], network: async () => { throw new TypeError('Failed to fetch') } })
    expect(await (await w.navigate(req)).text()).toBe(OLD)
  })
})

describe('the install keeps only pages that match its own file list', () => {
  const base = readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8')
  const page = (entry: string, css: string) => `<!doctype html><script type="module" src="${entry}"></script><link rel="stylesheet" href="${css}">`

  async function runInstall(pages: Record<string, string>, extra: { cssType?: string } = {}) {
    const required = ['/assets/index-NEW.js', '/assets/app-NEW.css']
    const kept = new Map<string, Response>()
    const caches = {
      open: async (name: string) => ({ put: async (k: string, r: Response) => { if (name.includes('pages')) kept.set(k, r) }, match: async () => undefined }),
    }
    const net = async (u: string) => {
      if (pages[u]) return new Response(pages[u], { headers: { 'content-type': 'text/html' } })
      return new Response('x', { headers: { 'content-type': u.endsWith('.css') ? (extra.cssType ?? 'text/css') : 'text/javascript' } })
    }
    const source = base.replace('"__DUELWISE_PRECACHE__"', JSON.stringify({ version: 't', required, optional: [], pages: Object.keys(pages) }))
    const sandbox: Record<string, unknown> = { self: { addEventListener() {}, location: { origin: 'https://duelwise.test' } }, URL, Response, Set, indexedDB: {}, caches, fetch: net }
    vm.createContext(sandbox)
    vm.runInContext(source + '\nthis.install = install', sandbox)
    const done = (sandbox.install as () => Promise<void>)().then(() => 'ok', (e: Error) => e.message)
    return { result: await done, kept: [...kept.keys()] }
  }

  test('a page that names this version\'s files is kept; one from the previous deploy (an edge that is behind) is skipped', async () => {
    const r = await runInstall({ '/play': page('/assets/index-NEW.js', '/assets/app-NEW.css'), '/play/chess': page('/assets/index-OLD.js', '/assets/app-OLD.css') })
    expect(r.result).toBe('ok')
    expect(r.kept).toEqual(['/play'])
  })

  test('a stylesheet answered as an HTML page fails the install instead of being kept as the file', async () => {
    const r = await runInstall({}, { cssType: 'text/html; charset=utf-8' })
    expect(r.result).toContain('is a page, not a file')
  })
})

describe('the static cache never serves a page as a file', () => {
  const base = readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8').replace('"__DUELWISE_PRECACHE__"', '{"version":"t","required":[],"optional":[],"pages":[]}')
  function load(cached: Response | undefined, net: Response) {
    const map = new Map<string, Response>()
    if (cached) map.set('/assets/app-X.css', cached)
    const written: string[] = []
    const statics = {
      match: async (r: { url: string }) => map.get(new URL(r.url).pathname)?.clone(),
      put: async (r: { url: string }, res: Response) => { written.push(new URL(r.url).pathname); map.set(new URL(r.url).pathname, res) },
      delete: async (r: { url: string }) => map.delete(new URL(r.url).pathname),
    }
    const sandbox: Record<string, unknown> = { self: { addEventListener() {}, location: { origin: 'https://duelwise.test' } }, URL, Response, indexedDB: {}, caches: { open: async () => statics }, fetch: async () => net.clone() }
    vm.createContext(sandbox)
    vm.runInContext(base + '\nthis.staticFirst = staticFirst', sandbox)
    return { run: () => (sandbox.staticFirst as (r: { url: string }) => Promise<Response>)({ url: 'https://duelwise.test/assets/app-X.css' }), map, written }
  }
  const css = () => new Response('a{}', { headers: { 'content-type': 'text/css' } })
  const page = () => new Response('<html>', { headers: { 'content-type': 'text/html' } })

  test('a good cached file is served without the network', async () => {
    const w = load(css(), page())
    expect(await (await w.run()).text()).toBe('a{}')
  })
  test('a cached HTML page under a style name is deleted and replaced from the network', async () => {
    const w = load(page(), css())
    expect(await (await w.run()).text()).toBe('a{}')
    expect(w.written).toEqual(['/assets/app-X.css'])
  })
  test('an HTML answer from the network is returned but never kept as the file', async () => {
    const w = load(undefined, page())
    expect((await w.run()).headers.get('content-type')).toContain('text/html')
    expect(w.written).toEqual([])
    expect(w.map.size).toBe(0)
  })
})

describe('the music is optional', () => {
  test('files under /assets/audio/ are listed as optional, never required', () => {
    const list = buildPrecacheList(site({ ...BUILD, 'assets/audio/opengameart/cc0-music/music/lobby.mp3': 'm', 'assets/audio/opengameart/cc0-music/stingers/win.mp3': 'w', 'assets/audio/clip.ogg': 'o' }))
    expect(list.optional).toContain('/assets/audio/opengameart/cc0-music/music/lobby.mp3')
    expect(list.optional).toContain('/assets/audio/opengameart/cc0-music/stingers/win.mp3')
    expect(list.optional).toContain('/assets/audio/clip.ogg')
    expect(list.required.some((u) => u.startsWith('/assets/audio/'))).toBe(false)
  })

  const source = readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8')

  test('the install still succeeds when every music file fails to download', async () => {
    const src = source.replace('"__DUELWISE_PRECACHE__"', JSON.stringify({ version: 't', required: ['/assets/a.js'], optional: ['/assets/audio/m/lobby.mp3'], pages: [] }))
    const put: string[] = []
    const caches = { open: async () => ({ put: async (k: string) => void put.push(k), match: async () => undefined }) }
    const net = async (u: string) => (u.includes('/audio/') ? new Response('nope', { status: 404 }) : new Response('x', { headers: { 'content-type': 'text/javascript' } }))
    const sandbox: Record<string, unknown> = { self: { addEventListener() {}, location: { origin: 'https://duelwise.test' } }, URL, Response, Set, indexedDB: {}, caches, fetch: net }
    vm.createContext(sandbox)
    vm.runInContext(src + '\nthis.install = install', sandbox)
    await (sandbox.install as () => Promise<void>)()
    expect(put).toEqual(['/assets/a.js'])
  })

  test('a Range request for a kept file is answered 206 with the right bytes (Safari needs this)', async () => {
    const src = source.replace('"__DUELWISE_PRECACHE__"', '{"version":"t","required":[],"optional":[],"pages":[]}')
    const sandbox: Record<string, unknown> = { self: { addEventListener() {}, location: { origin: 'https://duelwise.test' } }, URL, Response, Set, indexedDB: {}, caches: {}, fetch: () => {} }
    vm.createContext(sandbox)
    vm.runInContext(src + '\nthis.parseRange = parseRange; this.rangeFromCache = rangeFromCache', sandbox)
    const parse = sandbox.parseRange as (h: string | null, n: number) => number[] | null
    expect(parse('bytes=0-3', 10)).toEqual([0, 3])
    expect(parse('bytes=4-', 10)).toEqual([4, 9])
    expect(parse('bytes=-3', 10)).toEqual([7, 9])
    expect(parse('bytes=2-99', 10)).toEqual([2, 9])
    expect(parse('bytes=20-30', 10)).toBeNull()
    expect(parse('bytes=0-1,4-5', 10)).toBeNull()
    expect(parse(null, 10)).toBeNull()
    // A header with several ranges is not supported: the whole file comes back with 200.
    const whole = await (sandbox.rangeFromCache as (r: unknown, h: Response) => Promise<Response>)({ headers: new Headers({ range: 'bytes=0-1,4-5' }) }, new Response('0123456789'))
    expect(whole.status).toBe(200)
    expect(await whole.text()).toBe('0123456789')
    const hit = new Response('0123456789', { headers: { 'content-type': 'audio/mpeg' } })
    const req = { headers: new Headers({ range: 'bytes=2-5' }) }
    const res = await (sandbox.rangeFromCache as (r: unknown, h: Response) => Promise<Response>)(req, hit)
    expect(res.status).toBe(206)
    expect(res.headers.get('content-range')).toBe('bytes 2-5/10')
    expect(await res.text()).toBe('2345')
  })
})

describe('the worker never saves a page it fetched while the player browses', () => {
  const source = readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8').replace('"__DUELWISE_PRECACHE__"', '{"version":"t","required":[],"optional":[],"pages":[]}')
  const html = '<!doctype html><script type="module" src="/assets/index-a.js"></script><p>signed in as me@example.test, user u-123</p>'

  function run(deleted: string[] = [], existing: string[] = []) {
    const puts: string[] = []
    const fakeCache = { match: async () => undefined, put: async (k: string | { url: string }) => void puts.push(typeof k === 'string' ? k : k.url), delete: async () => true }
    const sandbox: Record<string, unknown> = {
      self: { addEventListener() {}, location: { origin: 'https://duelwise.test' }, clients: { claim: async () => {} } }, URL, Response, indexedDB: {}, setTimeout, clearTimeout,
      caches: { open: async () => fakeCache, keys: async () => existing, delete: async (n: string) => void deleted.push(n) },
      // A real same-origin answer has type 'basic'; the Response constructor makes 'default'.
      fetch: async () => Object.defineProperty(new Response(html, { status: 200, headers: { 'content-type': 'text/html' } }), 'type', { value: 'basic' }),
    }
    vm.createContext(sandbox)
    vm.runInContext(source + '\nthis.navigate = navigate; this.activate = activate', sandbox)
    return { puts, sandbox: sandbox as { navigate: (r: { url: string }, keep?: boolean) => Promise<Response>; activate: () => Promise<void> } }
  }

  test('a navigation to any page, personal or not, is answered but never written to a cache', async () => {
    for (const path of ['/friends', '/account', '/settings', '/report/abc', '/play/chess', '/']) {
      const { puts, sandbox } = run()
      const res = await sandbox.navigate({ url: 'https://duelwise.test' + path }, true)
      expect(await res.text()).toContain('signed in as')
      await new Promise((r) => setTimeout(r, 5))
      expect(puts).toEqual([])
    }
  })

  test('on activate every older worker cache is dropped, including the page caches that may hold personal pages', async () => {
    const deleted: string[] = []
    const { sandbox } = run(deleted, ['duelwise-pages-OLD', 'duelwise-static-OLD', 'duelwise-pages-t', 'duelwise-static-t', 'other'])
    await sandbox.activate()
    expect(deleted.sort()).toEqual(['duelwise-pages-OLD', 'duelwise-static-OLD'])
  })
})

describe('a page that failed to precache at install is refilled by the next good visit', () => {
  const html = (entry: string) => `<!doctype html><script type="module" src="${entry}"></script><link rel="stylesheet" href="/assets/app-aaa.css"><p>signed in as me@example.test</p>`
  const source = (pages: string[]) => readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8').replace('"__DUELWISE_PRECACHE__"', JSON.stringify({ version: 't', required: ['/assets/index-a.js', '/assets/app-aaa.css'], optional: [], pages }))

  function run(pages: string[], body: string, saved: string[] = []) {
    const puts: string[] = []
    const credentials: unknown[] = []
    const kept = new Set(saved)
    const fakeCache = {
      match: async (key: string | { url: string }) => (kept.has(typeof key === 'string' ? key : new URL(key.url).pathname) ? new Response('saved') : undefined),
      put: async (k: string | { url: string }) => void puts.push(typeof k === 'string' ? k : k.url),
    }
    const sandbox: Record<string, unknown> = {
      self: { addEventListener() {}, location: { origin: 'https://duelwise.test' } }, URL, Response, Set, indexedDB: {}, setTimeout, clearTimeout,
      caches: { open: async () => fakeCache },
      fetch: async (_u: unknown, init?: { credentials?: string }) => { credentials.push(init?.credentials); return new Response(body, { status: 200, headers: { 'content-type': 'text/html' } }) },
    }
    vm.createContext(sandbox)
    vm.runInContext(source(pages) + '\nthis.navigate = navigate', sandbox)
    return { puts, credentials, navigate: (path: string) => (sandbox as { navigate: (r: { url: string }) => Promise<Response> }).navigate({ url: 'https://duelwise.test' + path }) }
  }
  const settle = () => new Promise((r) => setTimeout(r, 10))

  test('a precache page missing from the page cache is fetched without cookies and kept after an ok answer', async () => {
    const w = run(['/play/chess'], html('/assets/index-a.js'))
    await w.navigate('/play/chess')
    await settle()
    expect(w.puts).toEqual(['/play/chess'])
    // The refill fetch (second call) carries no credentials; the first call is the browser's own navigation.
    expect(w.credentials.slice(1)).toEqual(['omit'])
  })

  test('a page already in the cache is not fetched again', async () => {
    const w = run(['/play/chess'], html('/assets/index-a.js'), ['/play/chess'])
    await w.navigate('/play/chess')
    await settle()
    expect(w.puts).toEqual([])
    expect(w.credentials.length).toBe(1)
  })

  test('personal and other pages are still never cached, even with a precache list', async () => {
    for (const path of ['/friends', '/account', '/settings', '/report/abc', '/']) {
      const w = run(['/play/chess'], html('/assets/index-a.js'))
      const res = await w.navigate(path)
      expect(await res.text()).toContain('signed in as')
      await settle()
      expect(w.puts).toEqual([])
      expect(w.credentials.length).toBe(1)
    }
  })

  test('a refill from an older deploy (files this worker does not list) is not kept', async () => {
    const w = run(['/play/chess'], html('/assets/index-OLD.js'))
    await w.navigate('/play/chess')
    await settle()
    expect(w.puts).toEqual([])
  })
})

describe('a page that takes longer than the wait limit still refills the page cache', () => {
  const html = '<!doctype html><script type="module" src="/assets/index-a.js"></script><link rel="stylesheet" href="/assets/app-aaa.css">'
  // NAV_TIMEOUT_MS cut to 20 ms; the real page answers after 60 ms, which is the weak-link case.
  const source = readFileSync(join(import.meta.dirname, '..', 'sw', 'sw.js'), 'utf8')
    .replace('"__DUELWISE_PRECACHE__"', JSON.stringify({ version: 't', required: ['/assets/index-a.js', '/assets/app-aaa.css'], optional: [], pages: ['/play/chess'] }))
    .replace('const NAV_TIMEOUT_MS = 4000', 'const NAV_TIMEOUT_MS = 20')

  function run(status: number) {
    const puts: string[] = []
    let calls = 0
    const fakeCache = {
      match: async () => undefined,
      put: async (k: string | { url: string }) => void puts.push(typeof k === 'string' ? k : k.url),
    }
    const sandbox: Record<string, unknown> = {
      self: { addEventListener() {}, location: { origin: 'https://duelwise.test' } }, URL, Response, Set, indexedDB: {}, setTimeout, clearTimeout,
      caches: { open: async () => fakeCache },
      fetch: () => { calls++; return new Promise((r) => setTimeout(() => r(new Response(html, { status, headers: { 'content-type': 'text/html' } })), calls === 1 ? 60 : 0)) },
    }
    vm.createContext(sandbox)
    vm.runInContext(source + '\nthis.navigate = navigate', sandbox)
    return { puts, calls: () => calls, navigate: () => (sandbox as { navigate: (r: { url: string }) => Promise<Response> }).navigate({ url: 'https://duelwise.test/play/chess' }) }
  }
  const settle = () => new Promise((r) => setTimeout(r, 30))

  test('an ok page answered after the timeout is returned and the missing precache page is refilled', async () => {
    const w = run(200)
    const res = await w.navigate()
    expect(res.status).toBe(200)
    await settle()
    expect(w.puts).toEqual(['/play/chess'])
    expect(w.calls()).toBe(2)
  })

  test('a failed page answered after the timeout refills nothing', async () => {
    const w = run(500)
    const res = await w.navigate()
    expect(res.status).toBe(500)
    await settle()
    expect(w.puts).toEqual([])
    expect(w.calls()).toBe(1)
  })
})
