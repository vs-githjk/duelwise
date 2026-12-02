import { PRODUCT } from '@duelwise/core/src/product'
import type { CardData } from '../server/landing-fns'
import { GameTile } from '../components/GameTile'

/**
 * The landing's table: the game on a table on the rug, its name and its own line. It is information only, never a link and with no place card,
 * because the one way into a game is Step in. Kept apart from the picker's tables so the landing loads none of their code.
 */
export function InfoTable({ card }: { card: CardData }) {
  return (
    <div className="club-tbl" data-testid={`game-info-${card.game}`}>
      <span className="club-tt">
        <GameTile game={card.game} className="size-full" />
      </span>
      <span className="club-legs" />
      <span className="club-tag">
        <b role="heading" aria-level={3}>{PRODUCT.games[card.game].displayName}</b>
        <i data-testid={`info-note-${card.game}`}>{card.note}</i>
        {card.learnsFromHumans ? <span className="club-badge good" data-testid={`info-learns-chip-${card.game}`}>Learns from you</span> : null}
      </span>
    </div>
  )
}
