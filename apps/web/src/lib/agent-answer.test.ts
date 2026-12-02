import { expect, test } from 'bun:test'
import { agentAnswer } from './agent-answer'

const base = { name: 'Four in a Row', realtime: false, measuredCount: 4, champion: { state: 'measured' as const, siteElo: 1712.4 }, vsHard: { wins: 9, games: 20 } }

test('a rated game answers with its measured levels, champion Elo and the 30 days against Hard', () => {
  expect(agentAnswer(base)).toBe('The Four in a Row AI has 4 of 4 levels measured, and its Champion rates about 1712 on our site Elo scale. Players won 9 of 20 counted matches against Hard in the last 30 days.')
})

test('a realtime game answers with the champion reaction time instead of an Elo', () => {
  const s = agentAnswer({ ...base, name: 'Glasscut', realtime: true, champion: { state: 'measured', reactionFrames: 12 } })
  expect(s).toContain('Champion reacts in about 200 ms')
  expect(s).not.toMatch(/Elo/)
})

test('unmeasured levels are called in training, and an empty month is left out', () => {
  const s = agentAnswer({ ...base, measuredCount: 2, champion: { state: 'in-training' }, vsHard: { wins: 0, games: 0 } })
  expect(s).toContain('2 of 4 levels measured')
  expect(s).toContain('Champion is still in training')
  expect(s).not.toContain('last 30 days')
  expect(agentAnswer({ ...base, measuredCount: 0, champion: { state: 'in-training' }, vsHard: { wins: 0, games: 0 } })).toBe('No level of the Four in a Row AI has been measured yet, so all four are still in training.')
})
