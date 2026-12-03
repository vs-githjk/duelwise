import { ScrollCue } from '../components/ScrollCue'
import { SEATS } from '../clubhouse/floor'
import { Link, createFileRoute } from '@tanstack/react-router'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { validateRegistry, type Registry } from '@duelwise/agents/src/registry'
import { LEVELS, LEVEL_LABEL } from '../lib/level-info'
import { buildCast, type CastCell } from '../personas/cast'
import { personaFor, styleLine } from '../personas'
import { cn } from '../lib/cn'
import { EloExplainer } from '../components/SiteElo'
import { visibleRegistry, verifiedStrength } from '../lib/strength-gates'
import { pageHead } from '../lib/site-meta'
import { PAGE_SEO } from '../lib/seo-pages'
import { baseNote } from '../lib/tile-copy'

// Registry JSON ships inside the bundle, the same way the stats page reads it.
const FILES = import.meta.glob('../../../../packages/agents/registry/*.json', { eager: true, import: 'default' }) as Record<string, unknown>

function registries(): Partial<Record<GameId, Registry | null>> {
  const out: Partial<Record<GameId, Registry | null>> = {}
  for (const game of Object.keys(PRODUCT.games) as GameId[]) {
    const raw = Object.entries(FILES).find(([path]) => path.endsWith(`/${game}.json`))?.[1]
    out[game] = raw && validateRegistry(raw).ok ? visibleRegistry(raw as Registry) : null
  }
  return out
}

export const Route = createFileRoute('/ai')({
  head: () => pageHead({ path: '/ai', ...PAGE_SEO.ai }),
  component: TheAI,
})

/** Wide screens: table cells. Phones: each row becomes a card and each cell carries its opponent's name, so nothing scrolls sideways. */
const CELL = 'py-2.5 pr-3 align-top max-sm:block max-sm:border-t max-sm:border-line max-sm:py-2 max-sm:before:mb-0.5 max-sm:before:block max-sm:before:font-sans max-sm:before:text-xs max-sm:before:font-semibold max-sm:before:text-muted max-sm:before:content-[attr(data-label)]'

function Cell({ cell, label }: { cell: CastCell; label: string }) {
  if (cell.state === 'in-training') {
    return (
      <td className={CELL} data-label={label} data-state="in-training">
        <span className="font-semibold text-warn-ink">In training</span>
        <span className="block text-xs text-muted">{cell.practice && cell.reason.startsWith('In training') ? 'Early version, not yet strength tested.' : cell.reason}</span>
      </td>
    )
  }
  return (
    <td className={CELL} data-label={label} data-state="measured">
      <span className={cn(cell.strength.startsWith('site Elo') && 'font-mono tabular')} data-testid="cast-strength">{cell.strength}</span>
      {cell.people ? <span className="block text-xs text-muted" data-testid="cast-people">{cell.people}</span> : null}
      {cell.reaction ? (
        <span className="block font-mono text-xs tabular text-muted" data-testid="cast-reaction">
          {`${cell.reaction.ms} ms (${cell.reaction.frames} frames)${cell.reaction.apm === null ? ', no action cap' : `, ${cell.reaction.apm} actions per minute`}`}
        </span>
      ) : null}
    </td>
  )
}

function TheAI() {
  const registryByGame = registries()
  const rows = buildCast(registryByGame)
  const games = Object.keys(PRODUCT.games) as GameId[]
  return (
    <div className="grid gap-8 py-8" data-testid="cast-page">
      <header className="grid max-w-prose gap-2">
        <h1 className="club-pagetitle">The AI</h1>
        <p className="text-muted">Four opponents sit down at every table. The same face means the same level in every game, and what each one can do is measured, never promised.</p>
      </header>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="The four opponents">
        {LEVELS.map((level) => {
          const p = personaFor(level)
          return (
            <li key={level} className="club-framed" data-testid={`cast-card-${level}`}>
              <div className="in grid content-start gap-3 pb-4">
              <div className="club-portrait">
                <img src={SEATS[level].src} srcSet={SEATS[level].srcSet} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" alt={`${p.name} at a table in the clubhouse`} loading="lazy" />
                <div className="club-portrait-plate">
                  <h2 className="club-brassplate">{p.name}</h2>
                  <p className="club-placecard !min-h-7 !px-3">{LEVEL_LABEL[level]}</p>
                </div>
              </div>
              <div className="grid content-start gap-3 px-4">
              <p className="text-sm">{p.bio}</p>
              <dl className="grid gap-1.5 text-sm">
                {games.map((g) => (
                  <div key={g} className="grid gap-px">
                    <dt className="text-xs font-semibold text-muted">{PRODUCT.games[g].displayName}</dt>
                    <dd>{verifiedStrength(registryByGame[g] ?? null, level) ? styleLine(level, g) : 'In training: this opponent\'s strength is still being checked.'}</dd>
                  </div>
                ))}
              </dl>
              </div>
              </div>
            </li>
          )
        })}
      </ul>
      <section className="grid gap-3" aria-labelledby="cast-games-title" data-testid="ai-game-links">
        <h2 id="cast-games-title" className="club-h2">The AI behind each game</h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((g) => (
            <li key={g}>
              <Link to="/agents/$game" params={{ game: PRODUCT.games[g].slug }} className="club-panel grid min-h-11 content-center gap-0.5 no-underline" data-testid={`ai-link-${g}`}>
                <span className="font-semibold text-action underline underline-offset-4">{PRODUCT.games[g].displayName}</span>
                <span className="text-sm text-muted">{baseNote(g)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-3" aria-labelledby="cast-table-title">
        <h2 id="cast-table-title" className="club-h2">How strong, measured</h2>
        <p className="max-w-prose text-sm text-muted">These numbers come from tests of each opponent. A level that has not passed its checks says so instead of showing a guess.</p>
        <p className="max-w-prose text-sm text-muted" data-testid="cast-people-note">Where a level says it is tuned to win a share of matches against an average player, that comes from test players built to play like ordinary people, with a person's hands, reaction time and mistakes. It is not yet a record against real players: we will quote one only once a level has 100 real matches.</p>
        <EloExplainer />
        <div className="club-panel">
        <ScrollCue>
          <table className="w-full table-fixed text-left text-sm sm:min-w-[40rem] max-sm:block" data-testid="cast-table">
            <caption className="sr-only">Measured strength by game and opponent</caption>
            <thead className="max-sm:sr-only">
              <tr className="border-b border-line text-muted">
                <th scope="col" className="py-2 pr-3 font-semibold">Game</th>
                {LEVELS.map((l) => (
                  <th key={l} scope="col" className="py-2 pr-3 font-semibold">{`${personaFor(l).name} (${LEVEL_LABEL[l]})`}</th>
                ))}
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {rows.map((r) => (
                <tr key={r.game} className="border-b border-line max-sm:mb-3 max-sm:block max-sm:rounded-card max-sm:border max-sm:px-3 max-sm:py-2" data-testid={`cast-row-${r.game}`}>
                  <th scope="row" className="py-2.5 pr-3 align-top font-semibold max-sm:block max-sm:py-1 max-sm:text-base">{r.displayName}</th>
                  {LEVELS.map((l) => (
                    <Cell key={l} cell={r.cells[l]} label={`${personaFor(l).name} (${LEVEL_LABEL[l]})`} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollCue>
        </div>
      </section>
    </div>
  )
}
