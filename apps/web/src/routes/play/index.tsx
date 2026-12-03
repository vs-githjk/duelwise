import { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute, getRouteApi, useRouter } from '@tanstack/react-router'
import type { GameId } from '@duelwise/core/src/product'
import { ClubhousePicker } from '../../clubhouse/ClubhousePicker'
import { PendingBar } from '../../components/PendingBar'
import { Welcome, useWelcomeGate } from '../../components/Welcome'
import { PreviewBadge } from '../../components/PreviewBadge'
import { useOnline } from '../../components/OfflineChip'
import { discoveredGames, extraFolders } from '../../games/registry'
import { getDashboardData, type DashboardData } from '../../server/landing-fns'
import { dashboardNote, loadDashboard } from '../../lib/dashboard-fallback'
import { pageHead } from '../../lib/site-meta'
import { PAGE_SEO } from '../../lib/seo-pages'

const root = getRouteApi('__root__')

export const Route = createFileRoute('/play/')({
  loader: async () => {
    const extras = await Promise.all(
      extraFolders().map(async (folder) => {
        const mod = await discoveredGames().find((g) => g.folder === folder)!.load()
        return { folder, title: mod.meta?.title ?? folder }
      }),
    )
    // In the browser the dashboard gets about 3.5 s: on a weak or missing connection the game list shows without it (Practice works offline).
    // On the server (the first load) it is awaited as before, so crawlers and a good link get the full page.
    if (typeof window === 'undefined') return { extras, dash: await getDashboardData(), offline: false, slow: false, late: undefined }
    // The registries are large; they load with /play, not with the entry chunk every page shares.
    const { registryFor } = await import('../../lib/registries')
    const measuredOf = (g: GameId) => (['easy', 'medium', 'hard', 'champion'] as const).filter((l) => registryFor(g)?.levels[l] && registryFor(g)?.measured[l]).length
    return { extras, ...(await loadDashboard(() => getDashboardData(), undefined, undefined, measuredOf)) }
  },
  head: () => pageHead({ path: '/play', ...PAGE_SEO.play }),
  // Step In on a weak link: after 300 ms the tap shows a slim bar and "Loading" instead of looking dead.
  // Only this page opts in; a router-wide default would also hit pages that hold a live match.
  pendingComponent: PendingBar,
  pendingMs: 300,
  pendingMinMs: 300,
  component: PlayIndex,
})

function PlayIndex() {
  const { extras, dash: first, offline: firstOffline, slow, late } = Route.useLoaderData()
  // A dashboard that answers after the 3.5 s limit on a working link replaces the empty one the moment it lands.
  const [arrived, setArrived] = useState<{ from: unknown; data: DashboardData } | null>(null)
  useEffect(() => {
    if (!late) return
    let alive = true
    void late.then((data) => { if (alive && data) setArrived({ from: late, data }) })
    return () => { alive = false }
  }, [late])
  const got = arrived && arrived.from === late ? arrived.data : null
  const dash = got ?? first
  const offline = got ? false : firstOffline
  const note = dashboardNote({ offline, slow: Boolean(slow) })
  const mine = dash.mine
  const viewer = root.useLoaderData()
  // The connection as the browser sees it now: a page reloaded from the saved copy with no connection shows Offline, never an old or empty score.
  const online = useOnline()
  // A page opened with no connection keeps its empty dashboard; when the connection comes back, read the dashboard again so the score and the player's record replace the fallback.
  const router = useRouter()
  const wasOnline = useRef(online)
  useEffect(() => {
    if (online && !wasOnline.current && firstOffline && !slow) void router.invalidate()
    wasOnline.current = online
  }, [online, firstOffline, slow, router])
  const [gate, setGate] = useWelcomeGate()
  // While the browser is still being read ('checking') the picker renders as it will for a returning player, so the server's HTML carries the H1 and a real link to every game for crawlers.
  // A first-time visitor gets the welcome as a cover over the picker, not instead of it: the server's picker never visibly swaps for another page, and its links stay for crawlers.
  const welcome = gate === 'welcome'
  // While the cover is up nothing behind it can take focus: the site header, footer and skip link go inert with the picker, and come back the moment it closes.
  useEffect(() => {
    if (!welcome) return
    const outside = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="skip-link"], body > div > header, body > div > footer'))
    for (const el of outside) el.inert = true
    return () => { for (const el of outside) el.inert = false }
  }, [welcome])
  return (
    <>
    <div aria-hidden={welcome || undefined} inert={welcome || undefined}>
    <ClubhousePicker
      cards={dash.cards}
      records={dash.records}
      mine={mine}
      signedIn={Boolean(viewer.user)}
      offline={offline || !online}
      unavailable={!dash.scoresOk}
      note={note ?? (online ? null : dashboardNote({ offline: true, slow: false }))}
      extras={extras.length ? extras.map((x) => (
        <div key={x.folder} data-testid={`game-card-${x.folder}`}>
          <Link to="/play/$game" params={{ game: x.folder }} className="club-notice" style={{ textDecoration: 'none', color: 'inherit' }}>
            <b>{x.title}</b>
            <PreviewBadge label="Experimental" />
            <span className="inline-flex min-h-11 items-center font-semibold text-action">Play</span>
          </Link>
        </div>
      )) : null}
    />
    </div>
    {welcome && (
      <div className="club-ground fixed inset-0 z-50 overflow-y-auto px-4 md:px-10" data-testid="welcome-cover">
        <div className="mx-auto max-w-content">
          <Welcome onDone={() => setGate('done')} />
        </div>
      </div>
    )}
    </>
  )
}
