import { useEffect, useRef } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { friendlyBoardLine } from '../../lib/copy'
import { gameBySlug } from '../../games/registry'
import { getLeaderboardView } from '../../server/leaderboard-fns'
import { getLevelBoardView } from '../../server/identity-fns'
import type { BoardColumn, LevelBoard } from '../../server/board'
import { Medal } from '../../clubhouse/Medals'
import { ruledRows, spareLines } from '../../lib/board-lines'
import { LEVELS, LEVEL_LABEL, boardPracticeLine } from '../../lib/level-info'
import { buildCast } from '../../personas/cast'
import { personaFor } from '../../personas'
import { registryFor } from '../../lib/registries'
import { orUnavailable } from '../../lib/unavailable'
import { looksOffline } from '../../components/ErrorBoundary'

export const Route = createFileRoute('/leaderboard/$game')({
  beforeLoad: async ({ params }) => {
    if (!gameBySlug(params.game)) throw notFound()
    return { seoHead: (await import('../../lib/seo-head')).gameHead('leaderboard', params.game) }
  },
  loader: async ({ params }) => {
    const game = gameBySlug(params.game)!
    return orUnavailable(async () => {
      const [view, board] = await Promise.all([getLeaderboardView({ data: { game } }), getLevelBoardView({ data: { game } })])
      return { ...view, board }
    }, looksOffline)
  },
  head: ({ match }) => match.context.seoHead ?? { meta: [{ title: `Leaderboard | ${PRODUCT.name}` }] },
  component: Leaderboard,
})

/** The database cannot be read right now (the site is up, the numbers are not). */
function Unavailable({ id }: { id: GameId }) {
  return (
    <section className="grid max-w-md justify-items-start gap-4 py-10" role="status" data-testid="leaderboard-unavailable">
      <h1 className="club-pagetitle">Leaderboard is unavailable right now</h1>
      <div className="club-statechalk">
        <b>No scores</b>
        <span>The scoreboard did not load.</span>
      </div>
      <p className="text-muted">The {PRODUCT.games[id].displayName} board cannot be read at the moment. Games still work. Try again in a little while.</p>
      <Link to="/play" className="club-btn2 club-back">
        Back to all games
      </Link>
    </section>
  )
}

function Leaderboard() {
  const id = gameBySlug(Route.useParams().game)!
  const data = Route.useLoaderData()
  const tabs = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = tabs.current
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (nav && active) nav.scrollLeft = active.offsetLeft - nav.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2
  }, [id])
  if ('unavailable' in data) return <Unavailable id={id} />
  const { rows, minGames, me, signedIn, ranked, board } = data
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-6 py-8" data-testid="leaderboard">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <h1 className="club-pagetitle min-w-0" data-testid="board-title">{PRODUCT.games[id].displayName} board, last {board.windowDays} days</h1>
        <nav ref={tabs} aria-label="Choose a game" className="club-tabs wrap" data-testid="leaderboard-switcher">
          {(Object.keys(PRODUCT.games) as GameId[]).map((g) => (
            <Link
              key={g}
              to="/leaderboard/$game"
              params={{ game: PRODUCT.games[g].slug }}
              aria-current={g === id ? 'page' : undefined}
            >
              {PRODUCT.games[g].displayName}
            </Link>
          ))}
        </nav>
      </div>
      <Link to="/play/$game" params={{ game: PRODUCT.games[id].slug }} className="club-step w-fit" data-testid="board-play-link">
        Play {PRODUCT.games[id].displayName}
      </Link>
      <LevelColumns board={board} id={id} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-6">
      <section className="club-framed" aria-labelledby="ratings-h" data-testid="ratings-section">
      <div className="in">
      <header className="club-colhead">
        <h2 id="ratings-h">Ratings</h2>
      </header>
      <div className="club-ledgerbody">
      {!ranked ? (
        <p className="club-slipnote max-w-xl" data-testid="leaderboard-unranked">
          {PRODUCT.games[id].displayName} matches do not change a rating yet, so this game has no leaderboard. Real-time matches count once the server can check the opponent's play the way it does for turn-based games.
        </p>
      ) : null}
      <p className="max-w-xl text-muted" hidden={!ranked}>
        Signed-in players appear here after {minGames} counted matches. Ratings are against the four AI opponents; a rating earned against an opponent still in training is provisional.
      </p>
      {ranked && me ? (
        <p className="max-w-xl rounded-lg bg-surface px-3 py-2 text-sm shadow-[0_0_0_1px_var(--club-paper-line)]" data-testid="leaderboard-me">
          Your rating: <span className="font-mono tabular">{me.elo}</span> after {me.games} counted {me.games === 1 ? 'match' : 'matches'}
          {me.games < minGames ? `. ${minGames - me.games} more to appear on the board.` : '.'}
        </p>
      ) : null}
      {!ranked ? null : rows.length === 0 ? (
        <div className="grid max-w-xl gap-3" data-testid="leaderboard-empty">
          <p className="text-muted">Nobody is on the board yet. {signedIn ? `Finish ${Math.max(minGames - (me?.games ?? 0), 1)} more counted ${minGames - (me?.games ?? 0) === 1 ? 'match' : 'matches'} to be the first.` : `Sign in and finish ${minGames} counted matches to be the first.`}</p>
          <p>
            {signedIn ? (
              <Link to="/play/$game" params={{ game: PRODUCT.games[id].slug }} className="club-step" data-testid="leaderboard-cta">
                Play {PRODUCT.games[id].displayName}
              </Link>
            ) : (
              <Link to="/signin" className="club-step" data-testid="leaderboard-cta">
                Sign in to get on the board
              </Link>
            )}
          </p>
        </div>
      ) : (
        <table className="club-table" data-testid="leaderboard-table">
          <caption className="sr-only">{PRODUCT.games[id].displayName} ratings</caption>
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Player</th>
              <th scope="col" className="r">Rating</th>
              <th scope="col" className="r">Matches</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.rank}>
                <td className="club-mono">{r.rank}</td>
                <td>{r.name}</td>
                <td className="r">{r.elo}</td>
                <td className="r">{r.games}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </div>
      </div>
      </section>
      <AiReference game={id} />
      </div>
    </section>
  )
}

function LevelColumns({ board, id }: { board: LevelBoard; id: GameId }) {
  const lines = ruledRows(board.columns)
  return (
    <div className="grid gap-4" data-testid="level-columns">
      <div className="club-cols">
        {board.columns.map((c) => (
          <Column key={c.level} c={c} game={id} lines={lines} />
        ))}
      </div>
      <p className="club-fineprint" data-testid="board-note">
        Wins at that level in the last {board.windowDays} days, then the game's margin (fewest moves or guesses, the better score), then who got there first. Names are what players typed, a repeated name gets a number, and guests are included.
        {friendlyBoardLine(id)}
      </p>
    </div>
  )
}

/** Spare lines of the ruled paper: the first one invites the viewer (or the first winner), the rest are blank. */
function Spare({ count, first }: { count: number; first: string | null }) {
  return (
    <>
      {Array.from({ length: Math.max(0, count) }, (_, i) => (
        <li key={`spare-${i}`} className="spare" aria-hidden={i > 0 || !first ? 'true' : undefined}>
          <span />
          <span className="name">{i === 0 && first ? first : ''}</span>
          <span />
        </li>
      ))}
    </>
  )
}

function Column({ c, game, lines }: { c: BoardColumn; game: GameId; lines: number }) {
  const name = personaFor(c.level).name
  const mine = c.rows.find((r) => r.me)
  const won = c.rows.length + c.more
  return (
    <section className="club-framed club-col" aria-label={`${name} column`} data-testid={`board-col-${c.level}`}>
      <div className="in">
        <header className="club-colhead">
          <Medal level={c.level} state={c.practice ? 'shut' : 'won'} />
          <h2>
            {name}
            <small>{LEVEL_LABEL[c.level]}</small>
          </h2>
          <span data-testid={`board-players-${c.level}`}>{c.practice ? 'In training' : `${c.players.toLocaleString('en-US')} played, ${won.toLocaleString('en-US')} won`}</span>
        </header>
        <div className="grid content-start">
          {c.practice ? (
            <p className="club-colnote !border-t-0" data-testid={`board-practice-${c.level}`}>
              {boardPracticeLine(game, name)}
            </p>
          ) : c.rows.length === 0 ? (
            <>
              <p className="club-colnote !border-t-0" data-testid={`board-empty-${c.level}`}>No wins at {LEVEL_LABEL[c.level]} yet. Be the first.</p>
              <ol className="club-ruled shadow-[0_-1px_0_var(--club-paper-line)]" data-testid={`board-spare-${c.level}`}>
                <Spare count={spareLines(lines, 1, 0)} first="Your name here" />
              </ol>
            </>
          ) : (
            <ol className="club-ruled" data-testid={`board-rows-${c.level}`}>
              {c.rows.map((r) => (
                <li key={r.rank} className={r.me ? 'me' : undefined} data-me={r.me ? 'true' : undefined}>
                  <span className="tabular">{r.rank}</span>
                  <span className="name truncate">{r.name}</span>
                  <span className="tabular">{r.wins} W</span>
                </li>
              ))}
              {c.more > 0 ? <li className="more">{c.more.toLocaleString('en-US')} more</li> : null}
              <Spare count={spareLines(lines, c.rows.length, c.more)} first={mine ? null : 'Your name here'} />
            </ol>
          )}
        </div>
        <div>
          {c.me && !mine ? (
            <div className="club-colfoot" data-testid={`board-me-${c.level}`}>
              <span className="tabular">{c.me.rank ?? ''}</span>
              <span className="min-w-0 truncate">{c.me.name}</span>
              <span className="tabular">{c.practice ? (c.me.wins > 0 ? `${c.me.wins} W` : '') : c.me.hidden ? 'hidden' : c.me.wins > 0 ? `${c.me.wins} W` : 'not yet'}</span>
            </div>
          ) : null}
          {c.me?.hidden && !c.practice ? <p className="club-colnote">You are hidden from the board. <Link to="/settings" className="text-action underline">Settings</Link></p> : null}
        </div>
      </div>
    </section>
  )
}

/** The AI opponents' measured strength in this game, so a player can place their own rating. Read from the registry. */
function AiReference({ game }: { game: GameId }) {
  const row = buildCast({ [game]: registryFor(game) }).find((r) => r.game === game)!
  return (
    <section className="club-framed" data-testid="leaderboard-ai" aria-labelledby="lb-ai-title">
     <div className="in">
      <header className="club-colhead">
        <h2 id="lb-ai-title">The AI opponents, for reference</h2>
      </header>
      <ul className="club-ruledlist club-ledgerbody grid text-sm">
        {LEVELS.map((l) => {
          const c = row.cells[l]
          return (
            <li key={l} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2" data-testid={`leaderboard-ai-${l}`}>
              <span className="font-semibold">{`${personaFor(l).name} (${LEVEL_LABEL[l]})`}</span>
              {c.state === 'measured' ? <span className="club-elo">{c.strength}</span> : <span className="font-mono tabular text-muted">In training</span>}
            </li>
          )
        })}
      </ul>
     </div>
    </section>
  )
}
