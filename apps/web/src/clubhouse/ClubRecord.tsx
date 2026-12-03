import { useEffect, useId, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { PRODUCT, type GameId, type Level } from '@duelwise/core/src/product'
import type { MyGameStats, MyRecord } from '../server/landing'
import { PROGRESS_EVENT, readPath } from '../lib/progress'
import { dayLabel, localDays, type LocalDay } from '../lib/local-days'
import { personaFor } from '../personas'
import { Medals } from './Medals'
import { publishedLevels } from './published'
import { beatenIn, guestLine, medalCount, medalStates, memberSummary, pathBeaten, recordKind, resultChip, type RecordKind } from './record'

const OUTCOME = { human: 'Win', ai: 'Loss', draw: 'Draw' } as const
const OUTCOME_CHIP = { human: 'w', ai: 'l', draw: 'd' } as const
const SHOWN = 5

/** What this browser remembers of each game's path. Empty until the browser has been read, so the server and the first paint agree. */
function useBrowserMedals(games: readonly GameId[]): Record<string, Level[]> {
  const [beaten, setBeaten] = useState<Record<string, Level[]>>({})
  useEffect(() => {
    const read = () => setBeaten(Object.fromEntries(games.map((g) => [g, pathBeaten(readPath(g))])))
    read()
    window.addEventListener(PROGRESS_EVENT, read)
    return () => window.removeEventListener(PROGRESS_EVENT, read)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games.join('|')])
  return beaten
}

function GameLink({ game }: { game: GameId }) {
  return (
    <Link to="/play/$game" params={{ game: PRODUCT.games[game].slug }}>
      {PRODUCT.games[game].displayName}
    </Link>
  )
}

/** Every game with its four medals, in two columns: what a guest has won in this browser, or the empty board a new guest starts from. */
function MedalBoard({ games, beaten, kind }: { games: readonly GameId[]; beaten: Record<string, Level[]>; kind: RecordKind }) {
  const half = Math.ceil(games.length / 2)
  const row = (g: GameId) => {
    const states = medalStates(beaten[g] ?? [], publishedLevels(g))
    return (
      <li key={g} className="club-row guest" data-testid={`medal-row-${g}`}>
        <b>
          <GameLink game={g} />
        </b>
        {/* The Next tag marks only a game the player has started, so a board of untouched games is not ten tags. */}
        <Medals states={states} tag={kind !== 'new' && states.includes('won')} />
        <i>{guestLine(states, kind)}</i>
      </li>
    )
  }
  return (
    <div className="club-recbody two">
      <ul className="club-rows">{games.slice(0, half).map(row)}</ul>
      <ul className="club-rows">{games.slice(half).map(row)}</ul>
    </div>
  )
}

function MemberRow({ game, mine, browser }: { game: GameId; mine: MyRecord; browser: Record<string, Level[]> }) {
  const r = mine.ratings.find((x) => x.game === game)
  const g: MyGameStats | undefined = mine.perGame.find((x) => x.game === game)
  const chip = g ? resultChip(g) : null
  return (
    <li className="club-row full" data-testid={`my-game-${game}`}>
      <b>
        <GameLink game={game} />
      </b>
      <Medals states={medalStates(beatenIn(game, mine, browser), publishedLevels(game))} />
      <span className="club-stat">
        {r ? (
          <span className="club-elo" aria-label={`Elo ${r.elo}`}>
            <small aria-hidden="true">ELO</small>
            {r.elo}
          </span>
        ) : (
          <span />
        )}
        {g ? (
          <span>
            Won{' '}
            <b>
              {g.won} of {g.total}
            </b>{' '}
            ({g.winRate}%)
          </span>
        ) : (
          <span>No finished match yet</span>
        )}
        {chip ? <span className={`club-chip ${chip.kind}`}>{chip.text}</span> : <span />}
      </span>
    </li>
  )
}

function Days({ activity }: { activity: string[] }) {
  // Bucketed in the browser so a late-evening match lands on the viewer's own date; the server cannot know the timezone.
  const [days, setDays] = useState<LocalDay[] | null>(null)
  useEffect(() => {
    setDays(localDays(activity, new Date(), -new Date().getTimezoneOffset()))
  }, [activity])
  const peak = Math.max(1, ...(days ?? []).map((d) => d.matches))
  return (
    <div className="club-daysrow" data-testid="my-days">
      <h3 className="club-h3">Matches per day, last 7 days</h3>
      <ol className="club-days" aria-label="Matches per day, last 7 days">
        {(days ?? []).map((d) => (
          <li key={d.day} data-n={d.matches}>
            <b>{d.matches}</b>
            <i style={{ height: `${Math.max(3, (d.matches / peak) * 22)}px` }} aria-hidden="true" />
            <span data-testid="my-day-label">{dayLabel(d.day)}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function MemberBody({ mine, games, browser }: { mine: MyRecord; games: readonly GameId[]; browser: Record<string, Level[]> }) {
  const played = Array.from(new Set([...mine.ratings.map((r) => r.game), ...mine.perGame.map((g) => g.game), ...games.filter((g) => (browser[g]?.length ?? 0) > 0)]))
  return (
    <div className="club-recbody member" data-testid="my-record">
      <div className="club-recfold">
        {played.length === 0 ? (
          <>
            <p className="club-empty">No rating yet. A rating appears after your first finished match.</p>
            <MedalBoard games={games} beaten={browser} kind="guest" />
          </>
        ) : (
          <>
            <ul className="club-rows">
              {played.slice(0, SHOWN).map((g) => (
                <MemberRow key={g} game={g} mine={mine} browser={browser} />
              ))}
            </ul>
            {played.length > SHOWN ? (
              <details className="club-more">
                <summary>All games</summary>
                <ul className="club-rows">
                  {played.slice(SHOWN).map((g) => (
                    <MemberRow key={g} game={g} mine={mine} browser={browser} />
                  ))}
                </ul>
              </details>
            ) : null}
          </>
        )}
        <Days activity={mine.activity} />
      </div>
      <div className="club-recside">
        <h3 className="club-h3">Recent matches</h3>
        {mine.recent.length === 0 ? (
          <p className="club-empty">No matches yet. Pick a game below.</p>
        ) : (
          <ul className="club-slips cols">
            {mine.recent.map((r) => (
              <li key={r.id} className="club-slip" data-testid={`my-match-${r.id}`}>
                <b>
                  {PRODUCT.games[r.game].displayName}, {personaFor(r.level).name}
                </b>
                {r.outcome ? <span className={`club-chip ${OUTCOME_CHIP[r.outcome]}`}>{OUTCOME[r.outcome]}</span> : <span className="club-chip n">Not counted</span>}
                <i>{r.learning}</i>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`

/**
 * "Your record", in a wood frame on the wall. Signed in: ratings, wins, streaks, a medal per opponent per game, recent matches and the week.
 * A guest: the medals this browser remembers, with one quiet line about signing in. A new guest: the same board, empty, saying where to start.
 * On a phone it is one brass-plated strip that opens.
 */
export function ClubRecord({ mine, games, signedIn = false }: { mine: MyRecord | null; games: readonly GameId[]; signedIn?: boolean }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const browser = useBrowserMedals(games)
  const medals = mine ? memberSummary(mine, browser).medals : medalCount(Object.values(browser))
  // A signed-in player whose record could not be read is neither a guest nor new: the board says so and offers no sign-in.
  const broken = signedIn && !mine
  const kind = recordKind(Boolean(mine) || signedIn, medals)
  const sum = mine ? memberSummary(mine, browser) : null
  return (
    <section className="club-rec" aria-label="Your record" data-testid="club-record" data-kind={kind} data-open={open ? 'true' : 'false'}>
      <div className="club-recin">
        <div className="club-rechead">
          <h2 className="club-brassplate">{kind === 'new' ? 'Your record starts here' : 'Your record'}</h2>
          <p className="club-recsum" data-testid="record-summary">
            {sum ? (
              <>
                <b>{plural(sum.medals, 'medal')}</b> · {sum.windowed ? `last ${sum.windowed} matches` : plural(sum.matches, 'match', 'matches')}
                {sum.best ? <span className="club-wideonly"> · {sum.best}</span> : null}
              </>
            ) : broken ? (
              <span>Record unavailable right now</span>
            ) : kind === 'guest' ? (
              <>
                <b>{plural(medals, 'medal')}</b> · <span className="club-wideonly">saved in this browser</span>
                <span className="club-narrowonly">guest</span>
              </>
            ) : (
              <>
                <span className="club-wideonly">
                  Beat an opponent to win their medal. Start with <b>Pip</b>, first at every table.
                </span>
                <span className="club-narrowonly">No medals yet</span>
              </>
            )}
          </p>
          <button type="button" className="club-rectoggle" aria-expanded={open} aria-controls={id} aria-label={open ? 'Hide your record' : 'Show your record'} onClick={() => setOpen((v) => !v)} data-testid="record-toggle" />
        </div>
        <div id={id} className="club-recdrop">
          {mine ? (
            <MemberBody mine={mine} games={games} browser={browser} />
          ) : broken ? (
            <div className="club-recfold">
              <p className="club-empty" data-testid="record-unavailable">Record unavailable. Your matches are safe; try again in a moment.</p>
            </div>
          ) : (
            <div className="club-recfold">
              <MedalBoard games={games} beaten={browser} kind={kind} />
              <p className="club-keep" data-testid="record-keep">
                <span>{kind === 'guest' ? 'You are playing as a guest. Sign in to keep your medals on every device, with ratings and your match history.' : 'No account needed. Sign in any time to keep your medals on every device.'}</span>
                <Link to="/signin">Sign in</Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
