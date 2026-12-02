import type { CSSProperties, ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { PRODUCT, type Level } from '@duelwise/core/src/product'
import type { CardData } from '../server/landing-fns'
import { GameTile } from '../components/GameTile'
import { PreviewBadge } from '../components/PreviewBadge'
import { personaFor } from '../personas'
import { KIND, SEATS, TABLE_BOTTOM } from './data'

/** One table on the rug. A game with no page yet is a plain plate marked In development, never a dead link. */
export function Table({ card, level, playable = true }: { card: CardData; level: Level; playable?: boolean }) {
  const cfg = PRODUCT.games[card.game]
  const inner = (
    <>
      <span className="club-tt">
        <GameTile game={card.game} className="size-full" />
      </span>
      <span className="club-legs" />
      <span className="club-tag">
        <b role="heading" aria-level={3}>{cfg.displayName}</b>
        <i>{playable ? KIND[card.game] : 'In development'}</i>
        {card.measured === 0 ? <PreviewBadge label="In training" className="club-badge" /> : null}
      </span>
    </>
  )
  if (!playable) return <span className="club-tbl" data-testid={`table-${card.game}`} aria-label={`${cfg.displayName}. In development.`}>{inner}</span>
  return (
    <Link to="/play/$game" params={{ game: cfg.slug }} className="club-tbl" aria-label={`Play ${cfg.displayName}. ${KIND[card.game]}. ${personaFor(level).name} is waiting.`} data-testid={`table-${card.game}`}>
      {inner}
    </Link>
  )
}

/** The featured table: the opponent in their seat with the game on the table, and a plate with Play. Without a page it is the same picture with no link. */
export function Featured({ card, level, chalk, playable = true }: { card: CardData; level: Level; chalk: ReactNode; playable?: boolean }) {
  const cfg = PRODUCT.games[card.game]
  const p = personaFor(level)
  const body = (
    <>
      <span className="club-seatcard" style={{ display: 'block' }}>
        <img className="club-seatpic" src={SEATS[level].src} srcSet={SEATS[level].srcSet} sizes="(min-width: 900px) 40vw, 100vw" alt={`${p.name} sitting at the ${cfg.displayName} table`} />
        {chalk}
        <span className="club-ontable" style={{ '--tb': String(TABLE_BOTTOM[level]) } as CSSProperties}>
          <span className="club-ttop">
            <GameTile game={card.game} className="size-full" />
          </span>
        </span>
      </span>
      <span className="club-heroplate">
        <b role="heading" aria-level={3}>{cfg.displayName}</b>
        <i>
          {playable ? `${KIND[card.game]}. ${p.name} is waiting.` : 'In development.'}
        </i>
        {card.measured === 0 ? <PreviewBadge label="In training" className="club-badge" /> : null}
        {playable ? <span className="club-play">Play</span> : null}
      </span>
    </>
  )
  if (!playable) return <div className="club-herotap club-herod" data-testid="table-featured">{body}</div>
  return (
    <Link to="/play/$game" params={{ game: cfg.slug }} className="club-herotap club-herod" aria-label={`Play ${cfg.displayName}. ${KIND[card.game]}. ${p.name} is waiting.`} data-testid="table-featured">
      {body}
    </Link>
  )
}

