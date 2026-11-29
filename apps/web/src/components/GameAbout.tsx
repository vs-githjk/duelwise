import { Link } from '@tanstack/react-router'
import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { LEVELS, LEVEL_LABEL } from '../lib/level-info'
import { gameSeo, whyPlay } from '../lib/seo-game'
import { personaFor, styleLine } from '../personas'
import { guides } from './how-to-play-data'

/**
 * The text under a game: what it is, who you play against and how to play. It is plain server-rendered
 * HTML (the game itself mounts on the client), so search engines and readers without scripts get real
 * words. The opponent lines and steps come from the same data the game's own menus use.
 */
export function GameAbout({ game }: { game: GameId }) {
  const cfg = PRODUCT.games[game]
  const seo = gameSeo(game)
  const guide = guides[game]
  return (
    <section className="mx-auto mt-10 grid w-full max-w-3xl gap-6 border-t border-line pt-8" aria-labelledby="about-h" data-testid="game-about">
      <div className="grid gap-2">
        <h2 id="about-h" className="font-display text-display-md">About {cfg.displayName}</h2>
        <p className="text-muted">{seo.intro}</p>
      </div>

      <div className="grid gap-3">
        <h3 className="font-display text-display-sm">The four opponents and how they play</h3>
        <ul className="grid gap-2 text-sm sm:grid-cols-2" data-testid="about-opponents">
          {LEVELS.map((level) => (
            <li key={level} className="grid content-start gap-1 rounded-card border border-line bg-surface p-4 shadow-card">
              <span className="font-semibold">
                {personaFor(level).name}
                <span className="font-normal text-muted">, {LEVEL_LABEL[level].toLowerCase()}</span>
              </span>
              <span className="text-muted">{styleLine(level, game)}</span>
            </li>
          ))}
        </ul>
        <p className="text-muted" data-testid="about-levels">{seo.levels}</p>
      </div>

      <div className="grid gap-3">
        <h3 className="font-display text-display-sm">How to play {cfg.displayName}</h3>
        <p>{guide.goal}</p>
        <ol className="grid list-decimal gap-2 pl-5 text-sm text-muted" data-testid="about-steps">
          {guide.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="text-sm">
          <span className="font-semibold">How you win. </span>
          <span className="text-muted">{guide.win}</span>
        </p>
        <p className="text-sm">
          <span className="font-semibold">Tip. </span>
          <span className="text-muted">{guide.tip}</span>
        </p>
      </div>

      <div className="grid gap-3">
        <h3 className="font-display text-display-sm">Strategy notes</h3>
        <ul className="grid list-disc gap-2 pl-5 text-sm text-muted" data-testid="about-strategy">
          {seo.strategy.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>

      <div className="grid gap-2">
        <h3 className="font-display text-display-sm">Why play {cfg.displayName} on {PRODUCT.name}</h3>
        <p className="text-sm text-muted">{whyPlay(game)}</p>
      </div>

      <p className="flex flex-wrap gap-x-2 text-sm text-muted">
        <Link to="/agents/$game" params={{ game: cfg.slug }} className="inline-flex min-h-11 items-center text-action underline-offset-2 hover:underline">
          How strong is the {cfg.displayName} AI?
        </Link>
        <Link to="/leaderboard/$game" params={{ game: cfg.slug }} className="inline-flex min-h-11 items-center text-action underline-offset-2 hover:underline">
          {cfg.displayName} leaderboard
        </Link>
      </p>
    </section>
  )
}
