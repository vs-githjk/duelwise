import { Suspense, lazy, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { extraFolders, gameBySlug, isPlayable, loadGame } from '../../games/registry'
import { GameAbout } from '../../components/GameAbout'
import { isMatchActive, subscribeMatchActive } from '../../lib/match-active'
import { gameSeo } from '../../lib/seo-game'

function resolve(slug: string): { folder: string; title: string } | null {
  const id = gameBySlug(slug)
  if (id) return { folder: id, title: PRODUCT.games[id].displayName }
  if (extraFolders().includes(slug)) return { folder: slug, title: slug }
  return null
}

export const Route = createFileRoute('/play/$game')({
  // The page renders on the server so the text under the game (an H1, the opponents, how to play) is in the HTML a search engine fetches.
  // The game itself is a client-only mount (see PlayGame): it uses workers, storage and the pointer. The server also runs the game check, so an unknown game gets a real 404 status.
  ssr: true,
  beforeLoad: async ({ params }) => {
    if (!resolve(params.game)) throw notFound()
    // The ten games' search copy is loaded here, not in the site's first script (lib/seo-head.ts).
    return { seoHead: (await import('../../lib/seo-head')).gameHead('play', params.game) }
  },
  head: ({ match, params }) => match.context.seoHead ?? { meta: [{ title: `${resolve(params.game)?.title ?? 'Play'} | ${PRODUCT.name}` }] },
  component: PlayGame,
})

/** What shows until the game mounts: the page's one H1, laid out like the game's own header so the heading barely moves when the game takes over. */
function GameStart({ id, title }: { id: GameId | null; title: string }) {
  return (
    <div className="mx-auto w-full max-w-[1100px] py-4" data-testid="game-start">
      <header className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="font-display text-display-md">{id ? gameSeo(id).h1 : title}</h1>
      </header>
      <p className="mt-2 text-muted">Loading the game.</p>
    </div>
  )
}

function PlayGame() {
  const { game } = Route.useParams()
  const target = resolve(game)!
  const id = gameBySlug(game)
  const playable = extraFolders().includes(target.folder) || isPlayable(target.folder as never)
  const Page = useMemo(() => (playable ? lazy(() => loadGame(target.folder)!) : null), [playable, target.folder])
  // The server and the first browser render show the same start screen; the game mounts after that.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  // The About text is for the page at rest (setup and result). While a match runs it steps aside, so the match screen is as tall as it always was and a start or a finish never leaves the page scrolled somewhere odd.
  const matchRunning = useSyncExternalStore(subscribeMatchActive, isMatchActive, () => false)
  if (!Page) {
    return (
      <>
        <section className="grid max-w-md gap-3 py-10" data-testid="not-built">
          <h1 className="font-display text-display-md">{target.title}</h1>
          <p className="text-muted">This game is still being built. Check back soon.</p>
          <Link to="/play" className="inline-flex min-h-11 items-center text-action">
            Back to all games
          </Link>
        </section>
        {id && <GameAbout game={id} />}
      </>
    )
  }
  return (
    <>
      {mounted ? (
        <Suspense fallback={<GameStart id={id} title={target.title} />}>
          <Page />
        </Suspense>
      ) : (
        <GameStart id={id} title={target.title} />
      )}
      {id && !matchRunning && <GameAbout game={id} />}
    </>
  )
}
