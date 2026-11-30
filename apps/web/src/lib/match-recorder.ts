import { useCallback, useEffect, useRef, useState } from 'react'
import type { FinishBody, StartBody } from '../server/match-handlers'
import type { MatchRecordV1 } from '@duelwise/core/src/match-record'
import { encodeRecordAsync } from '@duelwise/core/src/match-record'
import { PRODUCT, type GameId, type Level } from '@duelwise/core/src/product'
import { replay } from '@duelwise/core/src/replay'
import { hasRandomSide, sideForSeed } from '@duelwise/core/src/sides'
import { isSealed } from '@duelwise/core/src/sealed'
import { NO_OFFLINE_TICKETS, RATED_NOT_OPEN } from '@duelwise/core/src/rated-path'
import type { GameCore, Seat } from '@duelwise/core/src/types'
import { enqueueUpload, drainUploads, uploadStore, QUEUE_EVENT, type UploadOutcome } from './upload-queue'
import { notePlayed, refillTickets, settleConsumed, takeLocalTicket, type Ticket, type TicketOwner } from './tickets'
import { devSide } from './dev-side'
import { recordOffline, tallyLine } from './offline-record'
import { requestWakeDrain } from './pwa'
import { takeCall } from './progress'
import { isOffline, subscribeConnection } from './connection'
import { getPractice } from './practice'
import { setMatchActive } from './match-active'
import { cancelSlowStart, clearSlowStart, newSlowStart, offerSlowStart } from './slow-start'
import { beaconFinish, beaconResign, clearPending, clearResignedOnLeave, clearResignedOnRestore, resignOnPageLeave, postResign, retryPending, savePending, type ResignReply } from './integrity'

export interface RecorderInit {
  game: GameId
  matchId: string
  seed: number
  humanSeat: Seat
  agent: { version: string; level: Level }
  trainingAllowed: boolean
  device: MatchRecordV1['device']
  input: MatchRecordV1['input']
  /** Hold'em only: the chosen match length, written into the record. */
  options?: MatchRecordV1['options']
  /** Test hook for the clock. */
  now?: () => Date
}

export interface FinishedMatch {
  record: MatchRecordV1
  /** gzip bytes ready for upload. */
  bytes: Uint8Array
  /** True when replaying the record from its seed reproduces the played result and final hash. */
  ok: boolean
  error?: string
}

export interface RecorderMark {
  actions: number
  times: number
}

export interface MatchRecorder {
  /** Turn games: tick is the step index. Realtime: the frame; repeated inputs are dropped. */
  recordAction(tick: number, seat: Seat, action: number, humanInputMs?: number): void
  finish(core: GameCore<any, any, any>, finalState: unknown): Promise<FinishedMatch>
  /** Sets the seed of a sealed match once the server reveals it at the end; call before `finish`. */
  setSeed(seed: number): void
  /** A place in the action list (a hand boundary), to cut back to when a player leaves mid-hand. */
  mark(): RecorderMark
  /** Drops every action recorded after `mark`. */
  truncate(mark: RecorderMark): void
  /** Replaces the record's options (a leave adds `leftAfter`). */
  setOptions(options: MatchRecordV1['options']): void
  readonly actionCount: number
}

/**
 * Builds a MatchRecordV1 while a match is played and proves it with replay() before it is handed
 * on. Pure (no React), so tests and non-React callers can use it; `useMatchRecorder` wraps it.
 */
export function createMatchRecorder(init: RecorderInit): MatchRecorder {
  const now = init.now ?? (() => new Date())
  const startedAt = now().toISOString()
  const realtime = PRODUCT.games[init.game].kind === 'realtime'
  const actions: MatchRecordV1['actions'] = []
  const humanTimes: number[] = []
  const last: [number | null, number | null] = [null, null]
  let done = false
  let seed = init.seed
  let options = init.options

  return {
    setSeed(next) {
      if (done) throw new Error('recorder: match already finished')
      seed = next
    },
    mark: () => ({ actions: actions.length, times: humanTimes.length }),
    truncate(m) {
      if (done) throw new Error('recorder: match already finished')
      actions.length = Math.min(actions.length, m.actions)
      humanTimes.length = Math.min(humanTimes.length, m.times)
    },
    setOptions(next) {
      options = next
    },
    recordAction(tick, seat, action, humanInputMs) {
      if (done) throw new Error('recorder: match already finished')
      if (realtime) {
        if (last[seat] === action) return
        last[seat] = action
      }
      actions.push([tick, seat, action])
      if (humanInputMs !== undefined && seat === init.humanSeat && Number.isFinite(humanInputMs)) humanTimes.push(humanInputMs)
    },
    get actionCount() {
      return actions.length
    },
    async finish(core, finalState) {
      if (done) throw new Error('recorder: match already finished')
      if (!core.terminal(finalState)) throw new Error('recorder: game not finished')
      const result = core.result(finalState)
      if (!result) throw new Error('recorder: terminal state has no result')
      done = true
      const record: MatchRecordV1 = {
        schema: 1,
        matchId: init.matchId,
        game: init.game,
        coreVersion: core.version,
        agent: init.agent,
        seed,
        humanSeat: init.humanSeat,
        actions,
        ...(humanTimes.length > 0 ? { humanInputTimesMs: humanTimes } : {}),
        result,
        finalHash: core.hash(finalState),
        startedAt,
        endedAt: now().toISOString(),
        device: init.device,
        input: init.input,
        trainingAllowed: init.trainingAllowed,
        ...(options ? { options } : {}),
      }
      const check = replay(record, { core })
      return { record, bytes: await encodeRecordAsync(record), ok: check.ok, error: check.error }
    },
  }
}

/** The two server calls a counted match makes. Injected so tests and other callers need no network. */
export interface MatchApi {
  start(input: { game: GameId; level: Level; call?: Level; options?: MatchRecordV1['options']; practice?: boolean; sides?: 1; puckSync?: 1 }): Promise<StartBody>
  finish(bytes: Uint8Array): Promise<FinishBody>
  /** Gives up a counted match; the server scores it as a loss. */
  resign?(matchId: string, tick: number): Promise<ResignReply>
}

/** Where a match stands with the server. */
export type Upload =
  | { status: 'none' }
  | { status: 'uploading'; matchId?: string }
  /** `matchId` is the counted match, which is also the id of its report page. */
  | { status: 'counted'; matchId?: string; elo?: { before: number; after: number }; provisional?: boolean; unplayed?: boolean; loggedWin?: boolean }
  /** `elo` is set when the server charged the refused record as a loss. */
  | { status: 'rejected'; reason: string; elo?: { before: number; after: number }; provisional?: boolean }
  /** `kind: 'resign'` marks a failed give-up call; otherwise the finished record could not be uploaded. */
  | { status: 'failed'; message: string; kind?: 'resign' }
  /** An offline match saved on this device; it is uploaded and checked when the connection is back. */
  | { status: 'queued'; matchId: string }
  /** A queued match the server has now settled (its report page has the outcome). */
  | { status: 'synced'; matchId: string }
  /** A queued match the server answered but did not count (its slot expired, the opponent was updated, ...); `reason` says why. */
  | { status: 'not-counted'; matchId: string; reason: string }

export interface Session {
  seed: number
  /** The side this match gives the player: 0 moves first (White in chess), 1 moves second. The server's choice for a counted match, the seed's for an unrated one; always 0 in a game with no random side. */
  humanSeat: Seat
  /** Set only for a counted match: the server issued this seed and will check the record against it. */
  matchId?: string
  agentVersion?: string
  rated: boolean
  /** True for a Practice match: the server was told at the start, keeps the match and may train on it, and counts it nowhere competitive. */
  practice?: boolean
  /** True when the server withheld the seed (Word Duel): `seed` is 0 and must not be used for the game. */
  sealed?: boolean
  /** Why the match is not counted, when it is not. */
  unratedReason?: string
  /** True when the match runs on an offline ticket: counted later, when its record can be uploaded. */
  offline?: boolean
  /** Who the offline ticket was issued to; the queued record carries it so only that player's page sends it. */
  owner?: TicketOwner
}

const randomLocalSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!

/** A seed made on this device and the side it gives: for a match no server knows about. */
function localSession(game: GameId): { seed: number; humanSeat: Seat } {
  const seed = randomLocalSeed()
  return { seed, humanSeat: sideForSeed(game, seed) }
}

/** How long a Practice start may take before the match falls back to local play. A link with one bar can hold a request open for a minute. */
export const START_TIMEOUT_MS = 4000

/** How long a rated start may take before the page offers "Play Practice instead". */
export const SLOW_START_MS = 1500

/** What a start that is slow or being dropped tells the page; every field is optional. */
export interface StartLimits {
  /** The automatic time limit, for a Practice start only. */
  startMs?: number
  /** When a rated start is called slow. */
  slowMs?: number
  giveUp?: (matchId: string) => void
  /** A rated start is slow: `choose` plays local Practice now (and gives the start up if it ever answers). */
  onSlow?: (choose: () => void) => void
  /** The start settled one way or another: the slow offer is no longer needed. */
  onSettled?: () => void
}

class ChoseLocalPractice extends Error {}

/**
 * Runs the start call. A Practice start gives up waiting after `ms` (the caller then plays on the same fallbacks as a failed call).
 * A rated start has no timer: a rated row that was given up costs a signed-in player a loss, so only the player may drop it, with the
 * button `onSlow` receives. Either way, if the server's answer arrives after the match was dropped, the match it opened is given up at
 * once, so a start the player never saw is settled now instead of being scored as an abandon 45 to 105 minutes later.
 */
async function startWithin(opts: { ms?: number; slowMs: number; giveUp: (matchId: string) => void; onSlow?: (choose: () => void) => void }, call: () => Promise<StartBody>): Promise<StartBody> {
  let dropped = false
  const timers: ReturnType<typeof setTimeout>[] = []
  const started = call()
  started.then(
    (s) => { if (dropped && s && typeof s.matchId === 'string') opts.giveUp(s.matchId) },
    () => {},
  )
  const waits: Promise<never>[] = []
  if (opts.ms !== undefined) {
    waits.push(new Promise<never>((_, reject) => { timers.push(setTimeout(() => { dropped = true; reject(new Error('The server did not answer in time.')) }, opts.ms)) }))
  } else if (opts.onSlow) {
    const onSlow = opts.onSlow
    waits.push(new Promise<never>((_, reject) => {
      timers.push(setTimeout(() => onSlow(() => { dropped = true; reject(new ChoseLocalPractice('Practice chosen while the rated start was slow.')) }), opts.slowMs))
    }))
  }
  try {
    return await Promise.race([started, ...waits])
  } finally {
    for (const t of timers) clearTimeout(t)
  }
}

/**
 * The seed for a new match, on every page. A counted match takes its seed from the server (startMatch),
 * so a player cannot choose the position. `devSeed` (the ?seed query) makes an unrated match for tests
 * and bug reports; if the server cannot be reached the match still plays, unrated, and says so.
 */
export async function beginSession(
  api: MatchApi,
  game: GameId,
  level: Level,
  devSeed?: number,
  takeTicket: (game: GameId, level: Level) => Promise<Ticket | null> = takeLocalTicket,
  call?: Level,
  options?: MatchRecordV1['options'],
  practiceAsked = false,
  noTickets: readonly GameId[] = NO_OFFLINE_TICKETS,
  limits: StartLimits = {},
): Promise<Session> {
  // A game with no rated path is stored as Practice by the server whatever the start asks (match-handlers.ts); the page must read it the same way.
  const practice = practiceAsked || RATED_NOT_OPEN.includes(game)
  if (devSeed !== undefined) return { seed: devSeed, humanSeat: hasRandomSide(game) ? (devSide() ?? sideForSeed(game, devSeed)) : 0, rated: false, ...(practice ? { practice: true } : {}), unratedReason: 'This match used a fixed test seed, so it is not counted.' }
  try {
    // `sides: 1` tells the server this page plays whatever side it is given; a page without it is refused a random-side game (match-handlers.ts).
    // `puckSync: 1` tells the server this Glasscut page plays the opponent on the tick it decides, so the server can replay it (a start without it is stored as Practice).
    const s = await startWithin({ ...(practice ? { ms: limits.startMs ?? START_TIMEOUT_MS } : {}), slowMs: limits.slowMs ?? SLOW_START_MS, giveUp: limits.giveUp ?? ((id) => void beaconResign(id, 0)), onSlow: limits.onSlow }, () => api.start({ game, level, sides: 1, ...(game === 'puck' ? { puckSync: 1 as const } : {}), ...(call ? { call } : {}), ...(options ? { options } : {}), ...(practice ? { practice: true } : {}) }))
    if (typeof s.matchId !== 'string' || typeof s.seed !== 'number') throw new Error('bad reply')
    return { seed: s.seed, humanSeat: hasRandomSide(game) ? (s.humanSeat === 1 ? 1 : 0) : 0, matchId: s.matchId, agentVersion: s.agentVersion, rated: true, ...(practice ? { practice: true } : {}), ...(s.sealed === true ? { sealed: true } : {}) }
  } catch (e) {
    // The player tapped "Play Practice instead" on a slow rated start: a local Practice match, nothing offline-ticketed.
    if (e instanceof ChoseLocalPractice) return { ...localSession(game), rated: false, practice: true, unratedReason: 'Practice, not rated. You chose Practice while the rated start was slow, so this match is not saved.' }
    // No server: a ticket issued earlier (while online) keeps the match counted, once its record uploads.
    // A ticket was issued for a default match; a match of another length cannot use one, so it is played unrated.
    // A ticket is issued as a rated match, so a practice match never takes one: it is played here and not sent anywhere.
    // A game in NO_OFFLINE_TICKETS never takes one, even a ticket saved before that rule: offline there is a local match that counts nowhere.
    const ticket = options || practice || noTickets.includes(game) ? null : await takeTicket(game, level).catch(() => null)
    if (ticket) return { seed: ticket.seed, humanSeat: hasRandomSide(game) && ticket.humanSeat === 1 ? 1 : 0, matchId: ticket.matchId, agentVersion: ticket.agentVersion, rated: true, offline: true, owner: ticket.owner }
    if (practice) return { ...localSession(game), rated: false, practice: true, unratedReason: 'Practice, not rated. The server could not be reached, so this match is not saved.' }
    return { ...localSession(game), rated: false, unratedReason: options ? 'The server could not be reached, so a match of this length is not counted.' : offlineReason(game) }
  } finally {
    limits.onSettled?.()
  }
}

const offlineNow = isOffline

/** The calm line that says why an unrated match is unrated when the server was not reached. */
export function offlineReason(game: GameId): string {
  // A sealed game never has a ticket (the server keeps the hidden setup), so "saved match slots" would be false for it.
  if (game === 'word') return offlineNow() ? 'You are offline, so this Word Duel is unranked. It counts on your record on this device only.' : 'The server could not be reached, so this match is not counted.'
  if (NO_OFFLINE_TICKETS.includes(game)) return offlineNow() ? `You are offline, so this ${PRODUCT.games[game].displayName} match is not counted: Rated needs a connection, and Practice works offline.` : 'The server could not be reached, so this match is not counted. Rated needs a connection; Practice works offline.'
  if (isSealed(game)) return offlineNow() ? `You are offline, so this ${PRODUCT.games[game].displayName} match is unranked. It counts on your record on this device only.` : 'The server could not be reached, so this match is not counted.'
  // No game has offline tickets now, so there are no saved match slots to point at.
  return offlineNow() ? 'You are offline, so this match is not counted.' : 'The server could not be reached, so this match is not counted.'
}

/**
 * Sends the record to the server (one retry on a network error) and reports what it made of it. A record
 * that failed the client replay is sent too: the server stores it as finished and invalid, which settles
 * the match without a rating instead of leaving the row 'started' for the abandon rule to score as a loss.
 */
export async function uploadMatch(api: MatchApi, finished: FinishedMatch): Promise<Upload> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await api.finish(finished.bytes)
      if (r.valid) return { status: 'counted', matchId: finished.record.matchId, elo: r.elo, provisional: r.provisional }
      return { status: 'rejected', reason: r.reason ?? finished.error ?? 'The server could not verify this match.', ...(r.elo ? { elo: r.elo, provisional: r.provisional } : {}) }
    } catch (e) {
      if (attempt >= 1) return { status: 'failed', message: e instanceof Error ? e.message : 'Upload failed.' }
    }
  }
}

/** The real calls: the two server functions, loaded on first use so this file stays free of server code. */
export const serverApi: MatchApi = {
  async start(input) {
    const { startMatch } = await import('../server/matches')
    const r = (await startMatch({ data: input })) as StartBody | { error: string }
    if ('error' in r) throw new Error(r.error)
    return r
  },
  async finish(bytes) {
    const { finishMatch } = await import('../server/matches')
    const form = new FormData()
    form.append('record', new Blob([bytes as BlobPart], { type: 'application/gzip' }), 'record.json.gz')
    const r = (await finishMatch({ data: form })) as FinishBody | { error: string }
    if ('error' in r) throw new Error(r.error)
    return r
  },
  resign: postResign,
}

/** Phone, tablet or desktop from the viewport and pointer. Defaults to desktop outside a browser. */
export function detectDevice(): MatchRecordV1['device'] {
  if (typeof window === 'undefined') return 'desktop'
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const w = Math.min(window.innerWidth, window.innerHeight)
  if (coarse && w < 600) return 'phone'
  if (coarse) return 'tablet'
  return 'desktop'
}

export type MatchStatus = 'idle' | 'playing' | 'finished'

/**
 * React wrapper: `start` opens a recorder, `act` records a move, `finish` replays and returns the
 * record. The page owns the game state; this hook only observes it. T22 adds the upload.
 */
export function useMatchRecorder(game: GameId, api: MatchApi = serverApi) {
  const recorder = useRef<MatchRecorder | null>(null)
  const session = useRef<Session | null>(null)
  /** The slow-start token of the newest begin; leaving the page cancels it so a timer still armed shows nothing. */
  const slowTokenRef = useRef(0)
  const [status, setStatus] = useState<MatchStatus>('idle')
  const [finished, setFinished] = useState<FinishedMatch | null>(null)
  const [upload, setUpload] = useState<Upload>({ status: 'none' })
  const [unratedReason, setUnratedReason] = useState<string | null>(null)
  /** True while a counted match is live, so the page can say that leaving it resigns. */
  const [counted, setCounted] = useState(false)
  /** The counted match in progress and the latest tick, so a closing tab can resign it. Null otherwise. */
  const live = useRef<{ matchId: string; tick: number; practice?: boolean } | null>(null)
  /** The record of a finished counted match until the server answers, so a closing tab can still deliver it. */
  const pending = useRef<{ matchId: string; bytes: Uint8Array } | null>(null)
  /** A finished offline match waiting in the upload queue; the page tells the player when the server has settled it. */
  const queuedId = useRef<string | null>(null)

  // The flag is set and cleared synchronously where the match starts and ends (below); this only clears it when the page is left mid-match.
  useEffect(() => () => { setMatchActive(false); cancelSlowStart(slowTokenRef.current) }, [])

  // A counted match that is still running when the tab is hidden for good or the page unmounts is
  // resigned by beacon: closing the tab must not dodge a loss. pagehide also fires on a bfcache
  // freeze, which is the same as leaving for this purpose.
  useEffect(() => {
    const leave = (pageGone = false) => {
      const p = pending.current
      if (p) beaconFinish(p.bytes)
      const m = live.current
      if (!m) return
      live.current = null
      // Only a real page leave (reload, close, navigating away) is explained on the next load; unmounting inside the app is not.
      if (pageGone) resignOnPageLeave(game, m.matchId, m.tick, undefined, undefined, m.practice === true)
      else beaconResign(m.matchId, m.tick)
    }
    // Records an earlier page could not deliver (closed tab, offline) are sent now, before the abandon window.
    void retryPending()
    void drainUploads().catch(() => {})
    if (!isOffline()) void refillTickets([game])
    const online = () => { void retryPending(); void drainUploads().catch(() => {}); void refillTickets([game]) }
    const settled = (e: Event) => {
      const id = queuedId.current
      const detail = (e as CustomEvent<{ matchIds: string[]; outcomes?: UploadOutcome[] }>).detail
      if (id && detail.matchIds.includes(id)) {
        queuedId.current = null
        const outcome = detail.outcomes?.find((o) => o.matchId === id)
        setUpload(outcome && !outcome.counted ? { status: 'not-counted', matchId: id, reason: outcome.reason ?? 'the server did not accept it' } : { status: 'synced', matchId: id })
      }
    }
    window.addEventListener(QUEUE_EVENT, settled)
    const unsubscribe = subscribeConnection(() => { if (!isOffline()) online() })
    window.addEventListener('online', online)
    const onPageHide = () => leave(true)
    const onPageShow = (e: PageTransitionEvent) => clearResignedOnRestore(e.persisted)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('online', online)
      window.removeEventListener(QUEUE_EVENT, settled)
      unsubscribe()
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onPageShow)
      leave()
    }
  }, [game])

  /** Gets the seed for a new match (from the server unless `devSeed` is given). Call before the game's init. */
  const begin = useCallback(
    async (level: Level, devSeed?: number, options?: MatchRecordV1['options'], practice: boolean = getPractice()): Promise<Session> => {
      clearResignedOnLeave()
      const slowToken = newSlowStart()
      slowTokenRef.current = slowToken
      // A rated start that is slow shows "Connecting" and a Practice button on every game page (GameShell); Practice starts have an automatic limit instead.
      const s = await beginSession(api, game, level, devSeed, undefined, takeCall(game) ?? undefined, options, practice, undefined, { onSlow: (choose) => offerSlowStart(slowToken, game, choose), onSettled: () => clearSlowStart('offer', slowToken) })
      session.current = s
      setUnratedReason(s.unratedReason ?? null)
      // Online start: remember the level and top the offline ticket pool up in the background.
      if (s.rated && !s.offline && !s.practice) { notePlayed(game, level); void refillTickets([game]) }
      return s
    },
    [api, game],
  )

  const start = useCallback(
    (init: Omit<RecorderInit, 'game' | 'device' | 'input' | 'matchId'> & Partial<Pick<RecorderInit, 'device' | 'input' | 'matchId'>>) => {
      const issued = session.current
      recorder.current = createMatchRecorder({
        ...init,
        // A match on an offline ticket is recorded against the version the ticket was issued for (the server checks it).
        ...(issued?.offline && issued.agentVersion ? { agent: { ...init.agent, version: issued.agentVersion } } : {}),
        game,
        matchId: init.matchId ?? issued?.matchId ?? crypto.randomUUID(),
        device: init.device ?? detectDevice(),
        input: init.input ?? 'mouse',
      })
      setFinished(null)
      setUpload({ status: 'none' })
      // An offline ticket cannot be resigned (the server is out of reach and the ticket is not a match yet), so it is never "live".
      live.current = issued?.rated && issued.matchId && !issued.offline ? { matchId: issued.matchId, tick: 0, ...(issued.practice ? { practice: true } : {}) } : null
      setCounted(live.current !== null)
      // Synchronously, not from an effect: a reload decision made a moment from now must already see the match.
      setMatchActive(true)
      setStatus('playing')
    },
    [game],
  )

  /** Hands the recorder the real seed a sealed match learns at its end. */
  const setSeed = useCallback((seed: number) => recorder.current?.setSeed(seed), [])

  /** Notes that the match reached `tick` without recording an action (a resign mid-match reports it). */
  const reach = useCallback((tick: number) => {
    if (live.current) live.current.tick = Math.max(live.current.tick, tick)
  }, [])

  const act = useCallback((tick: number, seat: Seat, action: number, humanInputMs?: number) => {
    recorder.current?.recordAction(tick, seat, action, humanInputMs)
    if (live.current) live.current.tick = Math.max(live.current.tick, tick + 1)
  }, [])

  const mark = useCallback((): RecorderMark => recorder.current?.mark() ?? { actions: 0, times: 0 }, [])
  const truncate = useCallback((m: RecorderMark) => recorder.current?.truncate(m), [])
  const setOptions = useCallback((o: MatchRecordV1['options']) => recorder.current?.setOptions(o), [])

  const finish = useCallback(async (core: GameCore<any, any, any>, finalState: unknown) => {
    if (!recorder.current) throw new Error('useMatchRecorder: start() was not called')
    const was = live.current
    live.current = null
    setCounted(false)
    let out: FinishedMatch
    try {
      out = await recorder.current.finish(core, finalState)
    } catch (e) {
      // The record could not be made (encoding failed). The match is still open on the server, so it stays live: Resign and the leave beacon must reach it,
      // or a win would wait for the abandon sweep to charge it as a loss. Nothing was uploaded, so nothing can be sent twice.
      live.current = was
      setCounted(was !== null)
      throw e
    }
    recorder.current = null
    setFinished(out)
    setMatchActive(false)
    setStatus('finished')
    const issued = session.current
    session.current = null
    if (issued?.rated) {
      const matchId = out.record.matchId
      pending.current = { matchId, bytes: out.bytes }
      savePending(matchId, out.bytes)
      if (offlineNow()) {
        // No connection: the record waits in the upload queue and is sent, checked and counted when the player is back online.
        queuedId.current = matchId
        void enqueueUpload(matchId, out.bytes, undefined, issued.owner).then(() => settleConsumed(matchId)).catch(() => {}).then(requestWakeDrain)
        setUpload({ status: 'queued', matchId })
      } else {
        setUpload({ status: 'uploading', matchId })
        void enqueueUpload(matchId, out.bytes, undefined, issued.owner).then(() => settleConsumed(matchId)).catch(() => {}).then(() => uploadMatch(api, out)).then((u) => {
          // Counted or rejected means the server settled the row; only a failed upload keeps the record for a retry.
          if (u.status !== 'failed') {
            if (pending.current?.matchId === matchId) pending.current = null
            clearPending(matchId)
            void uploadStore.remove(matchId).catch(() => {})
          }
          if (u.status === 'failed' && issued.offline) {
            queuedId.current = matchId
            setUpload({ status: 'queued', matchId })
          } else setUpload(u)
        })
      }
    } else if (offlineNow() && out.ok && !issued?.practice) {
      // An unranked match played with no server and no ticket still counts on the player's own record, on this device.
      const tally = recordOffline(game, out.record.result, out.record.humanSeat)
      setUnratedReason((prev) => `${prev ?? ''} ${tallyLine(tally)}`.trim())
    }
    return out
  }, [api, game])

  /**
   * Gives up the match. A counted match tells the server (a loss, rating updated); an unrated one only
   * ends locally. Never throws: a failed call is reported through `upload`.
   */
  const resign = useCallback(async (tick?: number) => {
    const m = live.current
    live.current = null
    setCounted(false)
    recorder.current = null
    session.current = null
    setMatchActive(false)
    setStatus('finished')
    if (!m) return
    setUpload({ status: 'uploading' })
    try {
      const r = await (api.resign ?? postResign)(m.matchId, tick ?? m.tick)
      setUpload({ status: 'counted', matchId: m.matchId, elo: r.elo, provisional: r.provisional, unplayed: r.unplayed, loggedWin: r.loggedWin })
    } catch (e) {
      setUpload({ status: 'failed', message: e instanceof Error ? e.message : 'Resign failed.', kind: 'resign' })
    }
  }, [api])

  /** Forgets a counted match that never began (a sealed game whose setup request failed): no loss is charged and no call is made; the server settles the unplayed row itself. */
  const discard = useCallback(() => {
    live.current = null
    setCounted(false)
    recorder.current = null
    session.current = null
    setMatchActive(false)
    setStatus('idle')
  }, [])

  return { status, finished, upload, unratedReason, counted, begin, start, act, reach, setSeed, finish, resign, discard, mark, truncate, setOptions }
}
