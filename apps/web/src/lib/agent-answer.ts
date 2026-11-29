import { PRODUCT, type GameId } from '@duelwise/core/src/product'

/** The question an /agents page answers first. */
export function agentQuestion(id: GameId): string {
  return `How strong is the ${PRODUCT.games[id].displayName} AI?`
}

export interface AgentAnswerInput {
  name: string
  realtime: boolean
  /** Levels with a published, measured strength (of four). */
  measuredCount: number
  champion: { state: 'measured' | 'in-training'; siteElo?: number; reactionFrames?: number }
  /** Counted human matches against Hard in the last seven days. */
  vsHard: { wins: number; games: number }
}

/** The one or two sentences that open an /agents page: a direct answer built only from numbers the page already shows. */
export function agentAnswer(a: AgentAnswerInput): string {
  if (a.measuredCount === 0) return `No level of the ${a.name} AI has been measured yet, so all four are still in training.`
  const levels = `${a.measuredCount} of 4 levels measured`
  let first: string
  if (a.champion.state !== 'measured') first = `The ${a.name} AI has ${levels}, and its Champion is still in training.`
  else if (a.realtime && a.champion.reactionFrames !== undefined) first = `The ${a.name} AI has ${levels}, and its Champion reacts in about ${Math.round((a.champion.reactionFrames * 1000) / 60)} ms.`
  else if (!a.realtime && a.champion.siteElo !== undefined) first = `The ${a.name} AI has ${levels}, and its Champion rates about ${Math.round(a.champion.siteElo)} on our site Elo scale.`
  else first = `The ${a.name} AI has ${levels}.`
  const second = a.vsHard.games > 0 ? ` Players won ${a.vsHard.wins} of ${a.vsHard.games} counted matches against Hard in the last 7 days.` : ''
  return first + second
}
