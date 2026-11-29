import { checkAgentMoves, checkBudgetMs, type AgentCheck } from './agent-check'
import { isTimeCapped, makeServerAgent, publicBytes } from './agent-models'
import type { MatchRecordV1 } from '@duelwise/core/src/match-record'
import type { Level } from '@duelwise/core/src/product'
import { siteOrigin, type SiteEnv } from './origin'

/**
 * The H1 check as production runs it: the server's copy of the shipped opponent re-plays the record (agent-check.ts).
 * The page's e2e specs play a random-move opponent (dev only), which a real check would reject; their server sets
 * DUELWISE_AGENT_CHECK=off, honoured outside production builds only. Its own file so tests can load it without the vite-only registry glob that matches.ts uses.
 */
/**
 * Glasscut's opponent is checked bit for bit, but a new engine (another browser's math) could differ from the server's in a way no cheat explains. For the first week
 * a differing seat 1 code is "unverified" (the match is not counted, nothing is charged) and every one is logged with its level, first bad tick and browser class.
 * TODO 2026-12-06: flip this to 'forged' once a week of production logs shows zero honest mismatches.
 * Loss-dodge: an unverified rated finish must not let a player skip a loss they were heading for; that guard is Task 4 (rated Glasscut), see PLAN.md Conductor decisions.
 */
const PUCK_MISMATCH_AS = 'unverified' as const

export function serverVerifyAgent(env: SiteEnv = process.env): (rec: MatchRecordV1) => Promise<AgentCheck> {
  const site = siteOrigin(env)
  const off = env.DUELWISE_AGENT_CHECK === 'off' && env.NODE_ENV !== 'production'
  // Glasscut is the one game the off switch does not skip: its e2e opponent is the shipped one (no random-move stand-in), and the rated e2e case needs the real check (e2e/puck.spec.ts). Production never honours the switch for any game.
  return async (rec) => (off && rec.game !== 'puck' ? { kind: 'verified' } : checkAgentMoves(rec, { makeAgent: (g, l, seat) => makeServerAgent(g, l, seat, site), budgetMs: checkBudgetMs(rec.game, rec.agent.level as Level), timeCapped: isTimeCapped, puck: { loadModel: (path) => publicBytes(`/${path}`, site), mismatchAs: PUCK_MISMATCH_AS, onMismatch: (m) => console.warn(`puck mismatch: game=puck level=${m.level} tick=${m.tick} recorded=${m.recorded} expected=${m.expected} core=${m.coreVersion} agent=${m.agentVersion} browser=${rec.device}/${rec.input}`) } }))
}
