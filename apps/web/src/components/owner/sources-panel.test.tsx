import { expect, test } from 'bun:test'
import { renderToString } from 'react-dom/server'
import type { OwnerViewBody } from '../../server/telemetry-stats'
import { SourcesPanel } from './Panels'

test('a source named like an object property (__proto__, constructor) renders as its own text and never breaks the card', () => {
  const v = {
    range: '7d', bucketLabels: ['Nov 22', 'Nov 28'],
    sources: { total: 2, previous: 0, series: [1, 1], rows: [
      { source: '__proto__', visits: 1, previous: 0, campaigns: [], topPage: '/' },
      { source: 'constructor', visits: 1, previous: 0, campaigns: [], topPage: null },
    ] },
  } as unknown as OwnerViewBody
  const html = renderToString(<SourcesPanel v={v} />)
  expect(html).toContain('__proto__')
  expect(html).toContain('constructor')
})
