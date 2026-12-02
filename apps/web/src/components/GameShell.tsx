import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { PRODUCT, type GameId, type Level } from '@duelwise/core/src/product'
import { RATED_REALTIME } from '@duelwise/core/src/rated-path'
import { cn } from '../lib/cn'
import { LEVEL_LABEL } from '../lib/level-info'
import { Avatar } from '../personas/Avatar'
import { OpponentContext } from '../personas/context'
import { personaFor } from '../personas'
import { DesktopOnlyNotice } from './DesktopOnlyNotice'
import { PreviewBadge } from './PreviewBadge'
import { PracticeBadge } from './PracticeBadge'
import { setPractice, usePractice } from '../lib/practice'
import { ThinkingIndicator } from './ThinkingIndicator'
import { TrainingNotice } from './TrainingNotice'
import { nextMatchEpoch, type MatchEpoch } from '../lib/began-offline'
import { HowToPlay } from './HowToPlay'
import { SlowStart } from './SlowStart'
import { useSlowStart } from '../lib/slow-start'
import { GameSoundControl } from './GameSoundControl'
import { matchMusicWanted, moodForGame, setMatchMusic } from '../lib/music'
import { hasSeenGuide, markGuideSeen } from './how-to-play-data'
import { SetupSlotContext } from '../clubhouse/SetupStage'

const DESKTOP_QUERY = '(min-width: 900px) and (pointer: fine)'

function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(DESKTOP_QUERY)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  )
}

export interface GameShellProps {
  game: GameId
  /** Opponent level, shown in the header when a match is on. */
  level?: Level
  /** True while the agent has no measured strength. */
  preview?: boolean
  /** The badge words when `preview` is on. Realtime games call an unpublished level Practice. */
  previewLabel?: string
  /** True while the agent is choosing a move. */
  thinking?: boolean
  /** Right of the board on desktop, below it on a phone: move list, level picker, controls. */
  aside?: ReactNode
  /** Match result, below the board on phones and in the aside on desktop. */
  result?: ReactNode
  /** Extra header content, such as a mute toggle. */
  actions?: ReactNode
  /** The page's own word on whether a match is running (loading or playing). Games that show the result without a `result` slot (Tinderbox, Coldstore) pass it so the music stops at the result. */
  matchActive?: boolean
  onOpenGuide?: () => void
  /** A friend game on this device: nothing is rated, stored or trained on, so the training notice (and its server read) is left out. */
  friends?: boolean
  children: ReactNode
  className?: string
}

/**
 * The frame every play page uses: header with the game name, opponent level, preview badge and
 * thinking indicator; the board area; an aside that stacks under the board on a phone. Desktop-only
 * games show the notice on small or touch screens instead of mounting.
 */
export function GameShell({ game, level, preview, previewLabel, thinking = false, aside, result, actions, matchActive, onOpenGuide, friends = false, children, className }: GameShellProps) {
  const [guideOpen, setGuideOpen] = useState(false)
  useEffect(() => { if (!hasSeenGuide(game)) { markGuideSeen(game); setGuideOpen(true) } }, [game])
  // Every game page opens as Rated; a Practice pick lasts only as long as the page.
  useEffect(() => {
    setPractice(false)
    return () => setPractice(false)
  }, [game])
  const pick = usePractice()
  // "Play Practice instead" makes this match Practice without touching the saved pick, so the badge and the opponent context follow the session too.
  const slow = useSlowStart()
  const slowChosen = slow.phase === 'chosen' && slow.game === game
  const practicePick = pick || slowChosen
  const closeGuide = useCallback(() => setGuideOpen(false), [])
  const openGuide = () => { onOpenGuide?.(); setGuideOpen(true) }
  const cfg = PRODUCT.games[game]
  // Music lives only inside a match: on from Start (a level is picked) until the result shows, silent on the setup screen and everywhere else.
  const matchOn = matchMusicWanted({ level, result, matchActive })
  useEffect(() => {
    setMatchMusic(matchOn ? moodForGame(game) : null)
    return () => setMatchMusic(null)
  }, [matchOn, game])
  // Play again keeps the level, so the notice needs another way to know a new match began: the result going away, or matchActive rising.
  const epoch = useRef<MatchEpoch>({ epoch: 0, hadResult: false, wasActive: false })
  epoch.current = nextMatchEpoch(epoch.current, { hasResult: Boolean(result), matchActive: Boolean(matchActive) && level !== undefined })
  const isDesktop = useIsDesktop()
  const blocked = cfg.devices === 'desktop' && !isDesktop
  // The setup page draws the opponent across the table in this slot (the shared level picker fills it); a running match has none.
  const [stageSlot, setStageSlot] = useState<HTMLElement | null>(null)
  const setup = level === undefined && !blocked && !friends
  return (
    <OpponentContext.Provider value={{ game, level, practice: level !== undefined && practicePick }}>
    <SetupSlotContext.Provider value={setup ? stageSlot : null}>
    <div className={cn(setup && 'club-split', 'mx-auto grid w-full max-w-[1100px] grid-cols-[minmax(0,1fr)] gap-4 py-4 [@media(max-height:700px)]:gap-2 [@media(max-height:700px)]:py-2', className)} data-testid="game-shell" data-game={game}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link to="/play" data-testid="game-back" className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-sm font-semibold text-ink hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          All games
        </Link>
        <h1 className="font-display text-display-md [@media(max-height:700px)]:text-2xl">{cfg.displayName}</h1>
        {level ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2.5 text-xs font-semibold text-ink" data-testid="header-persona">
            <Avatar level={level} size={22} decorative />
            {`${personaFor(level).name} (${LEVEL_LABEL[level]})`}
          </span>
        ) : null}
        {preview ? <PreviewBadge label={previewLabel} /> : null}
        {level && practicePick ? <PracticeBadge /> : null}
        <ThinkingIndicator active={thinking} label={level ? `${personaFor(level).name} is thinking` : 'Thinking'} className="ml-1 max-lg:sr-only lg:min-w-44" />
        <div className="ml-auto flex items-center gap-2">
          {cfg.kind !== 'realtime' || (RATED_REALTIME.includes(game) && !friends) ? <Link to="/leaderboard/$game" params={{ game: cfg.slug }} preload={friends ? false : undefined} className="inline-flex min-h-11 items-center px-2 text-sm text-muted hover:text-ink" data-testid="game-leaderboard-link">
            Leaderboard
          </Link> : null}
          <button type="button" onClick={openGuide} aria-label={level ? "How to play" : undefined} className="min-h-11 min-w-11 rounded-control border border-line bg-surface px-3 text-sm font-semibold">{level ? "?" : "How to play"}</button>
          <GameSoundControl />
          {actions}
        </div>
      </header>
      {setup ? <div ref={setStageSlot} className="club-setup-slot" data-testid="setup-slot" /> : null}
      {blocked || friends ? null : <SlowStart game={game} />}
      {blocked || friends ? null : <TrainingNotice game={game} compact={level !== undefined} matchKey={epoch.current.epoch} />}
      {blocked ? (
        <DesktopOnlyNotice game={game} />
      ) : (
        <div className={cn('game-shell-content grid gap-4', Boolean(aside || result) && 'game-shell-content-with-aside')} data-has-result={result ? 'true' : undefined}>
          <div className="game-shell-main min-w-0">{children}</div>
          {result ? <div className="game-shell-result min-w-0">{result}</div> : null}
          {aside ? <aside className="game-shell-aside grid content-start gap-3">{aside}</aside> : null}
        </div>
      )}
    </div>
    {guideOpen ? <HowToPlay game={game} onClose={closeGuide} /> : null}
    </SetupSlotContext.Provider>
    </OpponentContext.Provider>
  )
}
