import type { ReactNode } from 'react'
import { chalkState, houseScore } from './data'

const n = (v: number) => v.toLocaleString('en-US')

/** The one title of the house score, on the landing and on /play. */
export const SCORE_TITLE = 'Wins, last 30 days'

/**
 * The house chalkboard: the one score of the site, from the opponents' 30-day rated records. Offline when the scores cannot be read,
 * Opening week while no match is counted. `num` lets the landing run the numbers up.
 */
export function HouseChalk({ records, offline = false, num }: { records: ReadonlyArray<{ wins: number; losses: number }>; offline?: boolean; num?: (value: number) => ReactNode }) {
  const score = houseScore(records)
  const state = chalkState(score, offline)
  const show = num ?? ((v: number) => <em>{n(v)}</em>)
  const label = state === 'offline' ? 'Offline: scores are not available' : state === 'counts' ? `${SCORE_TITLE}: agents ${n(score.agents)}, humans ${n(score.humans)}` : 'Opening week: no matches counted yet'
  return (
    <div className="club-chalk" role="img" aria-label={label} data-testid="house-chalk" data-state={state}>
      {state === 'offline' ? (
        <>
          <span>{SCORE_TITLE}</span>
          <b>Offline</b>
        </>
      ) : state === 'counts' ? (
        <>
          <span>{SCORE_TITLE}</span>
          <b>Agents {show(score.agents)}</b>
          <b>Humans {show(score.humans)}</b>
        </>
      ) : (
        <b>Opening week</b>
      )}
    </div>
  )
}
