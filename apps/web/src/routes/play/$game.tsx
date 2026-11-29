import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { extraFolders, gameBySlug, isPlayable, loadGame } from '../../games/registry'
import { GameAbout } from '../../components/GameAbout'
import { gameSeo } from '../../lib/seo-copy'
import { pageHead } from '../../lib/site-meta'
import { jsonLdScript } from '../../lib/structured-data'
import { breadcrumbJsonLd, videoGameJsonLd } from '../../lib/structured-data-game'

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
  beforeLoad: ({ params }) => {
    if (!resolve(params.game)) throw notFound()
  },
  head: ({ params }) => {
    const id = gameBySlug(params.game)
    if (!id) return { meta: [{ title: `${resolve(params.game)?.title ?? 'Play'} | ${PRODUCT.name}` }] }
    const seo = gameSeo(id)
    const h = pageHead({ path: `/play/${params.game}`, title: seo.title, description: seo.description })
    return { ...h, scripts: [jsonLdScript(videoGameJsonLd(id)), jsonLdScript(breadcrumbJsonLd(id))] }
  },
  component: PlayGame,
})

/** What shows until the game mounts: the page's one H1, in the same place the game's own heading takes over. */
function GameStart({ id, title }: { id: GameId | null; title: string }) {
  return (
    <div className="py-10" data-testid="game-start">
      <h1 className="font-display text-display-md">{id ? gameSeo(id).h1 : title}</h1>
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
      {id && <GameAbout game={id} />}
    </>
  )
}
