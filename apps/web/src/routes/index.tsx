import { Link, createFileRoute } from '@tanstack/react-router'
import { gameCountWord, PRODUCT } from '@duelwise/core/src/product'
import { ClubhouseHero } from '../clubhouse/ClubhouseHero'
import { Table } from '../clubhouse/Tables'
import { Face } from '../clubhouse/Medals'
import { FLOOR, FLOOR_WIDE, beatenLabel, chalkState, houseScore } from '../clubhouse/data'
import { useOnline } from '../components/OfflineChip'
import { LEVELS } from '../lib/level-info'
import { personaFor } from '../personas'
import { HowItLearns } from '../components/HowItLearns'
import { pageHead } from '../lib/site-meta'
import { PAGE_SEO } from '../lib/seo-pages'
import { homeJsonLd, jsonLdScript } from '../lib/structured-data'
import { getLandingData } from '../server/landing-fns'
import type { OpponentRecord } from '../server/board'

export const Route = createFileRoute('/')({
  loader: () => getLandingData(),
  head: () => ({ ...pageHead({ path: '/', ...PAGE_SEO.home }), scripts: homeJsonLd().map(jsonLdScript) }),
  component: Landing,
})

const n = (v: number) => v.toLocaleString('en-US')

/** The house chalkboard, per opponent: how often people beat each one over the 30 days, and the same two totals as the hall's board. */
function BigChalk({ records }: { records: OpponentRecord[] }) {
  const offline = !useOnline()
  const score = houseScore(records)
  const state = chalkState(score, offline)
  const lossesOf = (level: (typeof LEVELS)[number]) => records.find((r) => r.level === level)?.losses ?? 0
  if (state !== 'counts') {
    return (
      <div className="club-bigchalk" role="img" aria-label={state === 'offline' ? 'Offline: scores are not available' : 'Opening week: no matches counted yet'} data-testid="landing-chalk" data-state={state}>
        <b data-testid="chalk-count">{state === 'offline' ? 'Offline' : 'Opening week'}</b>
        <span>{state === 'offline' ? 'The scores come back with the connection.' : 'The first matches land here, with who won them.'}</span>
      </div>
    )
  }
  return (
    <div
      className="club-bigchalk"
      role="img"
      aria-label={`Beaten by people, last 30 days: ${LEVELS.map((l) => `${personaFor(l).name} ${beatenLabel(lossesOf(l)).toLowerCase()}`).join(', ')}. Humans ${n(score.humans)}, agents ${n(score.agents)}.`}
      data-testid="landing-chalk"
      data-state={state}
    >
      <span>Beaten by people, last 30 days</span>
      <ul className="club-tally">
        {LEVELS.map((l) => (
          <li key={l} data-testid={`chalk-tally-${l}`}>
            <Face level={l} />
            <b>{personaFor(l).name}</b>
            <em>{n(lossesOf(l))}</em>
            <i>{lossesOf(l) === 1 ? 'time' : 'times'}</i>
          </li>
        ))}
      </ul>
      <div className="club-totals">
        <span>
          Humans <em data-testid="chalk-count">{n(score.humans)}</em>
        </span>
        <span>
          Agents <em data-testid="chalk-count">{n(score.agents)}</em>
        </span>
      </div>
    </div>
  )
}

function Landing() {
  const data = Route.useLoaderData()
  return (
    <div className="club-bleed club-home">
      <ClubhouseHero records={data.records} />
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
                <Table card={c} level="easy" info />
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
          <BigChalk records={data.records} />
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

        <HowItLearns latest={data.learning} />
      </div>
    </div>
  )
}
