import { Link, createFileRoute } from '@tanstack/react-router'
import { gameCountWord, PRODUCT } from '@duelwise/core/src/product'
import { ClubhouseHero } from '../clubhouse/ClubhouseHero'
import { InfoTable } from '../clubhouse/InfoTable'
import { FLOOR, FLOOR_WIDE, chalkState, houseScore } from '../clubhouse/data'
import { useOnline } from '../components/OfflineChip'
import { LEVELS } from '../lib/level-info'
import { personaFor } from '../personas'
import { HowItLearns } from '../components/HowItLearns'
import { pageHead } from '../lib/site-meta'
import { PAGE_SEO } from '../lib/seo-pages'
import { homeJsonLd, jsonLdScript } from '../lib/structured-data'
import { getLandingData } from '../server/landing-fns'
import { readKeepingLast, seedLastGood, type LastGood } from '../lib/last-good'
import type { OpponentRecord } from '../server/board'

/** The last landing data this browser tab read, so a refresh on a flapping link (OfflineChip invalidates on reconnect) keeps the page instead of showing the offline error screen. */
const lastLanding: LastGood<Awaited<ReturnType<typeof getLandingData>>> = { value: undefined }

export const Route = createFileRoute('/')({
  loader: () => readKeepingLast(() => getLandingData(), lastLanding),
  head: () => ({ ...pageHead({ path: '/', ...PAGE_SEO.home }), scripts: homeJsonLd().map(jsonLdScript) }),
  component: Landing,
})

const n = (v: number) => v.toLocaleString('en-US')

/** An opponent's portrait as a picture file (the landing keeps its script small). */
function Face({ level }: { level: (typeof LEVELS)[number] }) {
  return <img src={`/personas/${personaFor(level).avatar}`} alt="" width={64} height={64} loading="lazy" decoding="async" />
}

/** The house chalkboard, per opponent: how often people beat each one over the 30 days, and the same two totals as the hall's board. */
export function BigChalk({ records, scoresOk }: { records: OpponentRecord[]; scoresOk: boolean }) {
  const offline = !useOnline()
  const score = houseScore(records)
  const state = chalkState(score, offline, !scoresOk)
  if (state !== 'counts') {
    return (
      <div className="club-bigchalk" data-testid="landing-chalk" data-state={state}>
        <b data-testid="chalk-count">{offline ? 'Offline' : state === 'unavailable' ? 'Scores unavailable' : 'Opening week'}</b>
        <span>{offline ? 'The scores come back with the connection.' : state === 'unavailable' ? 'The scores could not be read just now. Try again soon.' : 'The first matches land here, with who won them.'}</span>
      </div>
    )
  }
  return (
    <div className="club-bigchalk" data-testid="landing-chalk" data-state={state}>
      <span>Beaten by people, last 30 days</span>
      <ul className="club-tally">
        {LEVELS.map((l) => {
          const lost = records.find((r) => r.level === l)?.losses ?? 0
          return (
            <li key={l} data-testid={`chalk-tally-${l}`}>
              <Face level={l} />
              <b>{personaFor(l).name}</b>
              <em>{n(lost)}</em>
              <i>{lost === 1 ? 'time' : 'times'}</i>
            </li>
          )
        })}
      </ul>
      {score.agents + score.humans === 0 ? (
        <div className="club-totals">
          <span data-testid="chalk-none">No wins counted yet</span>
        </div>
      ) : (
        <div className="club-totals">
          <span>
            Humans <em data-testid="chalk-count">{n(score.humans)}</em>
          </span>
          <span>
            Agents <em data-testid="chalk-count">{n(score.agents)}</em>
          </span>
        </div>
      )}
    </div>
  )
}

function Landing() {
  const data = Route.useLoaderData()
  // A direct load hydrates from the server's loader data and the browser loader never runs, so keep that as the last good answer (browser only).
  seedLastGood(lastLanding, data)
  return (
    <div className="club-bleed club-home">
      <ClubhouseHero records={data.records} scoresOk={data.scoresOk} />
      <section className="club-hall club-games" aria-labelledby="six-games-h" data-testid="landing-games">
        <img className="club-plate tall" src={FLOOR.src} srcSet={FLOOR.srcSet} sizes="100vw" alt="" loading="lazy" />
        <img className="club-plate wide" src={FLOOR_WIDE.src} srcSet={FLOOR_WIDE.srcSet} sizes="100vw" alt="" loading="lazy" />
        <div className="club-in">
          <div className="club-headplate">
            <h2 id="six-games-h" className="club-h2">
              {gameCountWord()} games waiting
            </h2>
          </div>
          <ul className="club-floor">
            {data.cards.map((c) => (
              <li key={c.game}>
                <InfoTable card={c} />
              </li>
            ))}
          </ul>
        </div>
        <div className="club-meetrow">
          <p className="club-fineprint club-paperfine">Press Step in above to choose one. Unrated matches run in your browser; in a counted Word Duel match the server picks the opponent's words and in a counted Stormglass match it keeps the enemy fleet, so nobody can see them early. A level shows Practice until it passes our strength test.</p>
        </div>
      </section>

      <div className="club-wall2">
        <section className="club-sec" aria-labelledby="path-h" data-testid="landing-path">
          <h2 id="path-h" className="club-h2">
            How the path works
          </h2>
          <p>Every game has its own path. Clear a stop to open the next one. Practice matches never count, so you can try any opponent.</p>
          <div className="club-stairwell">
            <ol className="club-stairs">
              {LEVELS.map((l, i) => (
                <li key={l} className="club-stair" data-testid={`path-info-${l}`}>
                  <Face level={l} />
                  <small>Stop {i + 1}</small>
                  <h3>{personaFor(l).name}</h3>
                  <p>{i === 0 ? 'You start here, in every game.' : `Beat ${personaFor(LEVELS[i - 1]!).name} to unlock.`}</p>
                </li>
              ))}
            </ol>
            <div className="club-stairbase" />
          </div>
        </section>

        <section className="club-sec club-duo" aria-labelledby="board-h" data-testid="landing-board">
          <BigChalk records={data.records} scoresOk={data.scoresOk} />
          <div className="club-lbcopy">
            <h2 id="board-h" className="club-h2">
              The leaderboard
            </h2>
            <p>Every game has a board with a column for each opponent: who beat Pip, Marlow, Vesper or Sable, over the last 30 days. Everyone is on it by a name you choose, no account needed.</p>
            <Link to="/leaderboard/$game" params={{ game: PRODUCT.games.chess.slug }} className="club-link" data-testid="see-boards">
              See the boards
            </Link>
          </div>
        </section>

        <HowItLearns latest={data.learning} closing={data.closing} />
      </div>
    </div>
  )
}
