import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { PRODUCT, type GameId, type Level } from '@duelwise/core/src/product'
import type { CardData } from '../server/landing-fns'
import type { Board } from '../server/landing'
import { registryFor } from '../lib/registries'
import { LEVELS as LEVELS_LIST } from '../lib/level-info'
import { PROGRESS_EVENT, mergeServerPath, nextUp, readPath, writePath } from '../lib/progress'
import { Avatar } from '../personas/Avatar'
import { personaFor } from '../personas'
import { GameTile } from '../components/GameTile'
import { PreviewBadge } from '../components/PreviewBadge'
import { isPlayable } from '../games/registry'
import { Featured, Table } from './Tables'
import { chalkState, FLOOR, KIND, ROOM_PORTRAIT, SEATS, TABLE_BOTTOM, groupWaiting } from './data'

const n = (v: number) => v.toLocaleString('en-US')

function publishedLevels(game: GameId): Set<Level> {
  const reg = registryFor(game)
  return new Set(LEVELS_LIST.filter((l) => reg?.levels[l] && reg.measured[l]))
}

/** The opponent each table shows: the one the player faces next (from the path in this browser), else the first level with a measured strength. `fresh` is true once the browser is read and no stop is cleared anywhere. */
function useWaiting(games: GameId[]): { waiting: Record<string, Level>; fresh: boolean } {
  const initial = Object.fromEntries(games.map((g) => [g, LEVELS_LIST.find((l) => publishedLevels(g).has(l)) ?? 'easy'])) as Record<string, Level>
  const [state, setState] = useState<{ waiting: Record<string, Level>; fresh: boolean }>({ waiting: initial, fresh: false })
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
      setState({ waiting, fresh: !any })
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

function Chalk({ title, agents, humans, state }: { title: string; agents: number; humans: number; state: 'offline' | 'opening' | 'counts' }) {
  const any = state === 'counts'
  const offline = state === 'offline'
  return (
    <div className="club-chalk" role="img" aria-label={offline ? 'Offline: scores are not available' : any ? `${title}: agents won ${n(agents)}, humans won ${n(humans)}` : 'Opening week: no matches counted yet'}>
      {offline ? (
        <>
          <span>{title}</span>
          <b>Offline</b>
        </>
      ) : any ? (
        <>
          <span>{title}</span>
          <b>Agents <em>{n(agents)}</em></b>
          <b>Humans <em>{n(humans)}</em></b>
        </>
      ) : (
        <b>Opening week</b>
      )}
    </div>
  )
}

export interface ClubhousePickerProps {
  cards: CardData[]
  board: Board
  /** The game the signed-in player should play next; otherwise Four in a Row leads. */
  heroGame?: GameId
  /** The opponent the signed-in player's next challenge names; it seats at the featured table, whatever this browser's path says. */
  heroLevel?: Level
  /** The dashboard could not be read, so the scoreboard says Offline instead of Opening week. */
  offline?: boolean
  /** A signed-in player: the page shows its own heading first and the player's real opponent is seated, so the title plate and the first-visit line stay away. */
  signedIn?: boolean
  /** Pages in the code folder that are not in the game list yet. */
  extras?: ReactNode
  /** The offline or slow line, when there is one. */
  note?: string | null
}

/**
 * Every game is a table on the rug. One lit table for the next challenge with its opponent seated, the rest grouped by who is waiting.
 * Every table is a real link to its game page, so crawlers and keyboards get them with no script.
 */
export function ClubhousePicker({ cards, board, heroGame, heroLevel: nextLevel, offline = false, signedIn = false, extras, note }: ClubhousePickerProps) {
  const { waiting, fresh } = useWaiting(cards.map((c) => c.game))
  const hero = cards.find((c) => c.game === heroGame) ?? cards.find((c) => c.game === 'four') ?? cards[0]
  const rest = cards.filter((c) => c !== hero)
  const groups = groupWaiting(rest.map((c) => ({ game: c.game, level: waiting[c.game] ?? 'easy' })))
  const agents = board.aiWins
  const heroLevel: Level = hero ? (heroGame === hero.game && nextLevel ? nextLevel : (waiting[hero.game] ?? 'easy')) : 'easy'
  const phoneChalk = <Chalk title="This week" agents={agents} humans={board.humanWins} state={chalkState(board, offline)} />
  const deskChalk = <Chalk title="Wins this week" agents={agents} humans={board.humanWins} state={chalkState(board, offline)} />
  const floor = (
    <>
      {note ? (
        <p role="status" className="club-notice" data-testid="dash-offline-note">
          {note}
        </p>
      ) : null}
      {fresh && !note && !signedIn ? (
        <p role="status" className="club-notice" data-testid="first-visit-note">
          New here? Pip is at every table. Pick any game to start.
        </p>
      ) : null}
      {groups.map((g) => {
        const p = personaFor(g.level)
        return (
          <div className="club-grp" key={g.level} data-testid={`waiting-${g.level}`}>
            <div className="club-gh">
              <Avatar level={g.level} size={38} decorative />
              <b>{p.name}</b>
              <span>is waiting at {g.games.length === 1 ? '1 table' : `${g.games.length} tables`}</span>
            </div>
            <ul className="club-floor">
              {g.games.map((game) => {
                const card = cards.find((c) => c.game === game)!
                return (
                  <li key={game} data-testid={`game-card-${game}`}>
                    <Table card={card} level={g.level} playable={isPlayable(game)} />
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
      {extras}
    </>
  )
  return (
    <div className="club-bleed club-pick" data-testid="clubhouse-picker">
      <div className="club-side">
        <div className="club-sidein">
          <div className="club-cover">
            <img className="club-room" src={ROOM_PORTRAIT.src} srcSet={ROOM_PORTRAIT.srcSet} sizes="41vw" alt="" loading="lazy" />
            <div className="club-ui">{deskChalk}</div>
          </div>
        </div>
      </div>
      <div className="club-hall">
        {!signedIn ? <h1 className="club-title">Pick a game</h1> : null}
        <img className="club-plate" src={FLOOR.src} srcSet={FLOOR.srcSet} sizes="(min-width: 900px) 60vw, 100vw" alt="" />
        {hero ? (
          <div className="club-heroslot" data-testid={`game-card-${hero.game}`}>
            <Featured card={hero} level={heroLevel} chalk={phoneChalk} playable={isPlayable(hero.game)} />
          </div>
        ) : null}
        <div className="club-in">
          {floor}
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
    </div>
  )
}
