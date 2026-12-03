import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { PRODUCT, type GameId, type Level } from '@duelwise/core/src/product'
import type { CardData } from '../server/landing-fns'
import type { MyRecord } from '../server/landing'
import type { OpponentRecord } from '../server/board'
import { LEVELS as LEVELS_LIST } from '../lib/level-info'
import { PROGRESS_EVENT, mergeServerPath, nextUp, readPath, writePath } from '../lib/progress'
import { isPlayable } from '../games/registry'
import { HouseChalk } from './Chalk'
import { ClubRecord } from './ClubRecord'
import { Featured, Table } from './Tables'
import { FLOOR, FLOOR_WIDE } from './data'
import { floorCols, seatOrder } from './floor'
import { publishedLevels } from './published'

/** The opponent each table shows: the one the player faces next (from the path in this browser), else the first level with a measured strength. `fresh` is true once the browser is read and no stop is cleared anywhere. */
function useWaiting(games: GameId[]): { waiting: Record<string, Level>; fresh: boolean; ready: boolean } {
  const initial = Object.fromEntries(games.map((g) => [g, LEVELS_LIST.find((l) => publishedLevels(g).has(l)) ?? 'easy'])) as Record<string, Level>
  const [state, setState] = useState<{ waiting: Record<string, Level>; fresh: boolean; ready: boolean }>({ waiting: initial, fresh: false, ready: false })
  useEffect(() => {
    const read = () => {
      let any = false
      const waiting = Object.fromEntries(
        games.map((g) => {
          const pub = publishedLevels(g)
          const first = LEVELS_LIST.find((l) => pub.has(l)) ?? 'easy'
          const up = nextUp(readPath(g), (l) => !pub.has(l))
          if (up) any = true
          return [g, up ?? first]
        }),
      ) as Record<string, Level>
      setState({ waiting, fresh: !any, ready: true })
    }
    read()
    window.addEventListener(PROGRESS_EVENT, read)
    // The server's answer for every game in one request, a beat after the first paint; skipped offline. It merges the way a game page does (a win cleared a moment ago stays).
    let alive = true
    const timer = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return
      void import('../server/identity-fns')
        .then(({ getMyPaths }) => getMyPaths())
        .then((all) => {
          if (!alive) return
          for (const g of games) {
            const server = all[g]
            if (!server) continue
            const local = readPath(g)
            const merged = mergeServerPath(g, server, local, Date.now())
            if (LEVELS_LIST.some((l) => merged[l] !== local[l])) writePath(g, merged)
          }
        })
        .catch(() => {
          /* offline or signed out: the browser's own path stands */
        })
    }, 300)
    return () => {
      alive = false
      clearTimeout(timer)
      window.removeEventListener(PROGRESS_EVENT, read)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games.join('|')])
  return state
}

export interface ClubhousePickerProps {
  cards: CardData[]
  /** Each opponent's wins and losses against people over 30 days: the same records the landing's chalkboard shows. */
  records: OpponentRecord[]
  /** True for a signed-in player, even when `mine` could not be read. */
  signedIn?: boolean
  /** The signed-in player's record; null for a guest, whose record is read from this browser. */
  mine?: MyRecord | null
  /** The scores could not be read (no connection, or the dashboard did not answer), so the chalkboard says Offline instead of Opening week. */
  offline?: boolean
  /** The opponent records failed to read: the chalkboard says Scores unavailable, not Opening week. */
  unavailable?: boolean
  /** Pages in the code folder that are not in the game list yet. */
  extras?: ReactNode
  /** The offline or slow line, when there is one. */
  note?: string | null
}

/**
 * /play is one room, read top to bottom. The wall: the title, the house score, the next table with its opponent seated, and the player's record in a frame.
 * The floor: every other table on the rug in balanced rows, each with a place card for who is waiting. Every table is a real link to its game page,
 * so crawlers and keyboards get them with no script.
 */
export function ClubhousePicker({ cards, records, mine = null, signedIn = false, offline = false, unavailable = false, extras, note }: ClubhousePickerProps) {
  const { waiting, fresh, ready } = useWaiting(cards.map((c) => c.game))
  const next = mine?.nextChallenge ?? null
  const hero = cards.find((c) => c.game === next?.game) ?? cards.find((c) => c.game === 'four') ?? cards[0]
  const heroLevel: Level = hero ? (next && next.game === hero.game && !ready ? next.level : (waiting[hero.game] ?? 'easy')) : 'easy'
  const rest = seatOrder(cards.filter((c) => c !== hero).map((card) => ({ card, level: waiting[card.game] ?? ('easy' as Level) })))
  return (
    <div className="club-bleed club-pick" data-testid="clubhouse-picker">
      <div className="club-wallroom">
        <div className="club-wallin">
          <div className="club-wallhead">
            <h1>Pick a game</h1>
            <HouseChalk records={records} offline={offline} unavailable={unavailable} />
          </div>
          {hero ? (
            <div className="club-next" data-testid={`game-card-${hero.game}`}>
              <Featured card={hero} level={heroLevel} playable={isPlayable(hero.game)} next={Boolean(next && next.game === hero.game)} />
            </div>
          ) : null}
          <div className="club-recslot">
            <ClubRecord mine={mine} signedIn={signedIn || Boolean(mine)} games={cards.map((c) => c.game)} />
          </div>
        </div>
      </div>
      <div className="club-hall">
        <img className="club-plate tall" src={FLOOR.src} srcSet={FLOOR.srcSet} sizes="100vw" alt="" />
        <img className="club-plate wide" src={FLOOR_WIDE.src} srcSet={FLOOR_WIDE.srcSet} sizes="100vw" alt="" loading="lazy" />
        <div className="club-in">
          {note ? (
            <p role="status" className="club-notice" data-testid="dash-offline-note">
              {note}
            </p>
          ) : null}
          {fresh && !note && !mine ? (
            <p role="status" className="club-notice club-narrowonly" data-testid="first-visit-note">
              New here? Pip is at every table. Pick any game to start.
            </p>
          ) : null}
          <ul className="club-floor" style={{ '--cols-wide': floorCols(rest.length, 5) } as CSSProperties} data-testid="club-floor">
            {rest.map(({ card, level }) => (
              <li key={card.game} data-testid={`game-card-${card.game}`} data-waiting={level}>
                <Table card={card} level={level} playable={isPlayable(card.game)} />
              </li>
            ))}
          </ul>
          {extras ? <div className="club-extras">{extras}</div> : null}
        </div>
      </div>
      <div className="club-meetrow">
        <nav className="club-meet" aria-label="Meet the AI behind each game" data-testid="meet-the-ai">
          <span>Meet the AI behind each game</span>
          {cards.map((c) => (
            <Link key={c.game} to="/agents/$game" params={{ game: PRODUCT.games[c.game].slug }} data-testid={`ai-link-${c.game}`}>
              {PRODUCT.games[c.game].displayName}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  )
}
