import type { CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import { PRODUCT, type Level } from '@duelwise/core/src/product'
import type { CardData } from '../server/landing-fns'
import { GameTile } from '../components/GameTile'
import { PreviewBadge } from '../components/PreviewBadge'
import { personaFor } from '../personas'
import { Face } from './Medals'
import { KIND, SEATS, TABLE_BOTTOM } from './floor'

/**
 * One table on the rug, with a place card that names who is waiting at it. A game with no page yet is a plain plate marked In development, never a dead link.
 * (The landing's information-only table is InfoTable.)
 */
export function Table({ card, level, playable = true }: { card: CardData; level: Level; playable?: boolean }) {
  const cfg = PRODUCT.games[card.game]
  const p = personaFor(level)
  const inner = (
    <>
      {!playable ? null : (
        <span className="club-place">
          <Face level={level} />
          {p.name}
        </span>
      )}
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
    <Link to="/play/$game" params={{ game: cfg.slug }} className="club-tbl" aria-label={`Play ${cfg.displayName}. ${KIND[card.game]}. ${p.name} is waiting.`} data-testid={`table-${card.game}`}>
      {inner}
    </Link>
  )
}

/** The featured table: the opponent in their seat with the game on the table, and a plate with Play. Without a page it is the same picture with no link. `next` marks it as the signed-in player's next challenge. */
export function Featured({ card, level, playable = true, next = false }: { card: CardData; level: Level; playable?: boolean; next?: boolean }) {
  const cfg = PRODUCT.games[card.game]
  const p = personaFor(level)
  const body = (
    <>
      <span className="club-seatcard">
        <img className="club-seatpic" src={SEATS[level].src} srcSet={SEATS[level].srcSet} sizes="(min-width: 900px) 40vw, 100vw" alt={`${p.name} sitting at the ${cfg.displayName} table`} />
        <span className="club-ontable" style={{ '--tb': String(TABLE_BOTTOM[level]) } as CSSProperties}>
          <span className="club-ttop">
            <GameTile game={card.game} className="size-full" />
          </span>
        </span>
      </span>
      <span className="club-heroplate">
        {next ? <small data-testid="next-challenge">Your next challenge</small> : null}
        <b role="heading" aria-level={3}>{cfg.displayName}</b>
        <i>
          {playable ? `${KIND[card.game]}. ${p.name} is waiting.` : 'In development.'}
        </i>
        {card.measured === 0 ? <PreviewBadge label="In training" className="club-badge" /> : null}
        {playable ? <span className="club-play">Play</span> : null}
      </span>
    </>
  )
  if (!playable) return <div className="club-herotap" data-testid="table-featured">{body}</div>
  return (
    <Link to="/play/$game" params={{ game: cfg.slug }} className="club-herotap" aria-label={`Play ${cfg.displayName}. ${KIND[card.game]}. ${p.name} is waiting.`} data-testid="table-featured">
      {body}
    </Link>
  )
}
