import type { Kpis, OwnerViewBody } from '../server/telemetry-stats'
import { GamesPlayedPanel, SourcesPanel } from '../components/owner/Panels'

/** Local-only look at the owner "Games played" panel with made-up numbers. Not bundled in production. */
const matches = (value: number, previous: number, series: number[]) => ({ matches: { value, previous, series } }) as unknown as Kpis
const v = {
  range: '7d',
  bucketLabels: ['Nov 16', 'Nov 17', 'Nov 18', 'Nov 19', 'Nov 20', 'Nov 21', 'Nov 22'],
  kpisBy: {
    human: matches(14, 180, [6, 1, 1, 1, 2, 1, 2]),
    owner: matches(29, 40, [0, 0, 0, 0, 0, 0, 0]),
    test: matches(0, 0, [0, 0, 0, 0, 0, 0, 0]),
    total: matches(43, 220, [0, 0, 0, 0, 0, 0, 0]),
  },
  sources: { total: 64, previous: 41, series: [5, 12, 9, 7, 11, 8, 12], rows: [
    { source: 'direct', visits: 22, previous: 20, campaigns: [], topPage: '/' },
    { source: 'pinterest', visits: 17, previous: 0, campaigns: [{ campaign: 'clip-glasscut', visits: 9 }, { campaign: 'clip-holdem', visits: 8 }], topPage: '/play/glasscut' },
    { source: 'google', visits: 14, previous: 15, campaigns: [], topPage: '/play/four-in-a-row' },
    { source: 'friend-sam', visits: 6, previous: 0, campaigns: [{ campaign: 'glasscut', visits: 6 }], topPage: '/play/glasscut' },
    { source: 'reddit', visits: 5, previous: 6, campaigns: [], topPage: '/' },
  ] },
  friends: { value: 37, previous: 22, series: [4, 9, 6, 3, 5, 4, 6], byGame: [{ game: 'chess', count: 21 }, { game: 'four', count: 11 }, { game: 'holdem', count: 5 }] },
} as unknown as OwnerViewBody

export default function OwnerGamesView() {
  return (
    <div className="grid gap-8 py-8">
      <GamesPlayedPanel v={v} level={undefined} />
      <SourcesPanel v={v} />
      <GamesPlayedPanel v={v} level="hard" />
    </div>
  )
}
