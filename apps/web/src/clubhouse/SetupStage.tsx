import { createContext, useEffect, useState, type CSSProperties } from 'react'
import { PRODUCT, type GameId, type Level } from '@duelwise/core/src/product'
import { personaFor } from '../personas'
import { LEVEL_LABEL } from '../lib/level-info'
import { GameTile } from '../components/GameTile'
import { SEATS, TABLE_BOTTOM, sayLine } from './data'

/** The element at the top of the game page where the setup stage is drawn (set by GameShell, read by the shared level picker). */
export const SetupSlotContext = createContext<HTMLElement | null>(null)

let sableLosses: number | null = null
let askedAt = 0
let inflight: Promise<number | null> | null = null
const FRESH_MS = 60_000
/** One shared read: every setup page that opens while it runs waits for the same answer, and a later one reuses it for a minute. */
function readSableLosses(): Promise<number | null> {
  if (inflight) return inflight
  if (Date.now() - askedAt < FRESH_MS) return Promise.resolve(sableLosses)
  inflight = import('../server/landing-fns')
    .then(({ getOpponentRecordsView }) => getOpponentRecordsView())
    .then((rows) => {
      askedAt = Date.now()
      const r = rows.find((x) => x.level === 'champion')
      if (r && r.wins + r.losses > 0) sableLosses = r.losses
      return sableLosses
    })
    .catch(() => sableLosses)
    .finally(() => {
      inflight = null
    })
  return inflight
}

/** Sable's losses to people over 30 days, from the same cached numbers the landing shows; null until it arrives or when it cannot. */
function useSableLosses(): number | null {
  const [v, setV] = useState<number | null>(sableLosses)
  useEffect(() => {
    let alive = true
    void readSableLosses().then((n) => {
      if (alive && n !== null) setV(n)
    })
    return () => {
      alive = false
    }
  }, [])
  return v
}

/** The opponent sits across the table with the game on it; their line is in a bubble on a solid plate. */
export function SetupStage({ game, level, layout = 'side' }: { game: GameId; level: Level; layout?: 'side' | 'banner' }) {
  const p = personaFor(level)
  const cfg = PRODUCT.games[game]
  const losses = useSableLosses()
  const seat = SEATS[level]
  return (
    <div className="club-setup" data-testid="setup-stage" data-level={level} data-layout={layout}>
      <div className="club-scene">
        <img className="club-seatpic" src={seat.src} srcSet={seat.srcSet} sizes="(min-width: 900px) 440px, 100vw" alt={`${p.name} sitting across the table from you`} />
        <div className="club-opp">
          <b>{p.name}</b>
          <i>{LEVEL_LABEL[level]}</i>
        </div>
        <div className="club-bubble" data-open="true" aria-live="polite" data-testid="setup-bubble">
          {sayLine(level, losses)}
        </div>
        <div className="club-ontable" style={{ '--tb': String(TABLE_BOTTOM[level]) } as CSSProperties}>
          <span className="club-ttop" role="img" aria-label={cfg.displayName}>
            <GameTile game={game} className="size-full" />
          </span>
        </div>
      </div>
    </div>
  )
}
