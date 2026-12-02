import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { gameCountWord, type Level } from '@duelwise/core/src/product'
import { personaFor } from '../personas'
import { LEVEL_LABEL } from '../lib/level-info'
import type { OpponentRecord } from '../server/board'
import { DOOR_PORTRAIT, DOOR_WIDE, ROOM_PORTRAIT, ROOM_WIDE, ROOM_ORDER, SPOT_PORTRAIT, SPOT_WIDE, helloLine } from './data'

const n = (v: number) => v.toLocaleString('en-US')

/** 'ssr' is what the server and the first browser render show: doors shut, finished numbers in the HTML. */
type Phase = 'ssr' | 'pre' | 'open' | 'still'

/** A number that runs up from 0 once the doors are open. Without motion, or before the browser has taken over, it is the finished number. */
function Count({ end, phase }: { end: number; phase: Phase }) {
  const [shown, setShown] = useState(end)
  useEffect(() => {
    if (phase === 'pre') setShown(0)
    else if (phase === 'still' || phase === 'ssr') setShown(end)
    else {
      const t0 = performance.now() + 1300
      let raf = 0
      const tick = (t: number) => {
        const k = Math.max(0, Math.min(1, (t - t0) / 900))
        setShown(Math.round(end * (1 - Math.pow(1 - k, 3))))
        if (k < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
      return () => cancelAnimationFrame(raf)
    }
  }, [phase, end])
  return <em>{n(phase === 'ssr' || phase === 'still' ? end : shown)}</em>
}

/**
 * The clubhouse entrance. The painted doors open, the view pushes into the room, the counters run up, then the name plates appear.
 * The server renders the doors shut (class ch-pre) so the finished room never flashes first; the stylesheet ignores that state when the
 * visitor asks for reduced motion, and a noscript rule shows the room when scripting is off.
 */
export function ClubhouseHero({ records }: { records: OpponentRecord[] }) {
  const [phase, setPhase] = useState<Phase>('ssr')
  const [bubble, setBubble] = useState<{ level: Level; text: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const scene = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPhase('still')
      return
    }
    setPhase('pre')
    let alive = true
    let wait: ReturnType<typeof setTimeout> | undefined
    const imgs = [...(scene.current?.querySelectorAll('img') ?? [])]
    void Promise.all(imgs.map((im) => (im.decode ? im.decode().catch(() => undefined) : undefined))).then(() => {
      if (!alive) return
      wait = setTimeout(() => alive && setPhase('open'), 650)
    })
    return () => {
      alive = false
      clearTimeout(wait)
    }
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])

  const recOf = (l: Level) => records.find((r) => r.level === l)
  const played = (l: Level) => (recOf(l)?.wins ?? 0) + (recOf(l)?.losses ?? 0) > 0
  const agents = records.reduce((s, r) => s + r.wins, 0)
  const people = records.reduce((s, r) => s + r.losses, 0)
  const any = agents + people > 0
  const sable = recOf('champion')
  const first = personaFor('easy').name
  const pre = phase === 'ssr' || phase === 'pre'

  const say = (level: Level) => {
    setBubble({ level, text: helloLine(level, sable && played('champion') ? sable.losses : null) })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setBubble(null), 5200)
  }

  return (
    <section className="ch-land ch-bleed" aria-label="Introduction">
      <noscript>
        <style>{'.ch-pre .ch-room,.ch-pre .ch-chalk,.ch-pre .ch-ui{visibility:visible!important}.ch-pre .ch-room{transform:none!important}.ch-pre .ch-who{opacity:1!important;transform:translate(-50%,0)!important}.ch-pre .ch-facade{display:none!important}'}</style>
      </noscript>
      <div ref={scene} className={`ch-scene${pre ? ' ch-pre' : ''}`} data-testid="club-scene" data-phase={phase}>
        <div className="ch-cover">
          <picture>
            <source media="(min-width: 900px)" srcSet={ROOM_WIDE.srcSet} sizes="100vw" />
            <img
              className="ch-room"
              src={ROOM_PORTRAIT.src}
              srcSet={ROOM_PORTRAIT.srcSet}
              sizes="100vw"
              width={896}
              height={1200}
              alt="The old games club: tall arched windows, a scoreboard, shelves of game boxes, a trophy cabinet, and Marlow, Pip, Vesper and Sable waiting by a round rug"
              fetchPriority="high"
            />
          </picture>
          <div className="ch-ui">
            <div className="ch-chalk" aria-label={any ? `Wins, last 30 days: agents ${n(agents)}, humans ${n(people)}` : 'Opening week: no matches counted yet'}>
              {any ? (
                <>
                  <span>Wins, last 30 days</span>
                  <b>Agents <Count end={agents} phase={phase} /></b>
                  <b>Humans <Count end={people} phase={phase} /></b>
                </>
              ) : (
                <b>Opening week</b>
              )}
            </div>
            {ROOM_ORDER.map((level, i) => {
              const p = personaFor(level)
              const r = recOf(level)
              const has = played(level)
              const sp = SPOT_PORTRAIT[i]!
              const sw = SPOT_WIDE[i]!
              return (
                <button
                  key={level}
                  type="button"
                  className="ch-who"
                  style={{ '--i': i, '--sx': sp[0], '--sy': sp[1], '--wx': sw[0], '--wy': sw[1] } as React.CSSProperties}
                  data-testid={`fighter-${level}`}
                  onClick={() => say(level)}
                  aria-label={has ? `${p.name}, ${LEVEL_LABEL[level]}. Lost ${n(r!.losses)} ${r!.losses === 1 ? 'time' : 'times'} to people in 30 days.` : `${p.name}, ${LEVEL_LABEL[level]}. No matches yet.`}
                >
                  <b>{p.name}</b>
                  <i data-testid={`fighter-record-${level}`}>{has ? `${n(r!.losses)} ${r!.losses === 1 ? 'loss' : 'losses'}` : 'No matches yet'}</i>
                </button>
              )
            })}
          </div>
        </div>
        <div className="ch-bubble" role="status" data-open={bubble ? 'true' : 'false'}>{bubble?.text}</div>
        <div className="ch-facade" aria-hidden="true">
          <picture>
            <source media="(min-width: 900px)" srcSet={DOOR_WIDE.srcSet} sizes="100vw" />
            <img className="ch-wall" src={DOOR_PORTRAIT.src} srcSet={DOOR_PORTRAIT.srcSet} sizes="100vw" alt="" />
          </picture>
          <div className="ch-leaf l" />
          <div className="ch-leaf r" />
        </div>
      </div>

      <div className="ch-pitch" data-testid="club-pitch">
        <div className="ch-copy">
          <h1>
            Can you beat <em className="font-black italic text-action">my agents?</em>
          </h1>
          <p>{gameCountWord()} games. Four opponents. No account.</p>
        </div>
        <div className="ch-cta">
          <Link to="/play" className="ch-step big" data-testid="step-in">
            Step in
          </Link>
          <p className="ch-fine">Your first opponent is {first}.</p>
        </div>
      </div>
    </section>
  )
}
