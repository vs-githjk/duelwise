import type { Level } from '@duelwise/core/src/product'
import { personaFor } from '../personas'
import { LEVELS_ORDER } from './data'
import type { MedalState } from './record'

const WORD: Record<MedalState, string> = { won: 'won', next: 'next', open: 'not yet', shut: 'in training' }

/** The face on a medal: the opponent's portrait as a picture file, so a board of forty medals stays light. */
export function Face({ level, className }: { level: Level; className?: string }) {
  return <img className={className} src={`/personas/${personaFor(level).avatar}`} alt="" width={64} height={64} loading="lazy" decoding="async" />
}

/** One opponent's medal. `tag` adds the small Next label under the medal to win next. */
export function Medal({ level, state, tag = false, className }: { level: Level; state: MedalState; tag?: boolean; className?: string }) {
  return (
    <span className={className ? `club-medal ${className}` : 'club-medal'} data-s={state} data-level={level} title={`${personaFor(level).name}: ${WORD[state]}`}>
      {state === 'shut' ? null : <Face level={level} />}
      {tag && state === 'next' ? <small>Next</small> : null}
    </span>
  )
}

/** The four medals of one game, Pip to Sable, read out as one sentence. */
export function Medals({ states, tag = true }: { states: readonly MedalState[]; tag?: boolean }) {
  const won = LEVELS_ORDER.filter((_, i) => states[i] === 'won').map((l) => personaFor(l).name)
  const next = LEVELS_ORDER.find((_, i) => states[i] === 'next')
  const label = states.every((s) => s === 'shut')
    ? 'In training, no medals yet'
    : `${won.length ? `Beaten: ${won.join(', ')}` : 'No one beaten yet'}${next ? `. Next: ${personaFor(next).name}` : ''}`
  return (
    <span className="club-medals" role="img" aria-label={label}>
      {LEVELS_ORDER.map((l, i) => (
        <Medal key={l} level={l} state={states[i] ?? 'open'} tag={tag} />
      ))}
    </span>
  )
}
