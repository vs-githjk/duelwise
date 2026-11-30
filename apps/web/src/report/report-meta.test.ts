import { describe, expect, test } from 'bun:test'
import type { ReportBody } from './types'
import type { FullReportView, PrivateReportView } from '../server/report'
import { reportHeadMeta, reportShareable } from './report-meta'

const body = { game: 'chess', level: 'medium', outcome: 'win', reason: '', publicReason: '', moves: 5, durationMs: 1, blunders: null, evaluator: 'none', moments: [], series: null, wordRows: null, reaction: null, note: null } as ReportBody
const owner = (linkPublic: boolean) => ({ rating: null, signedIn: true, learning: { state: 'stored' as const }, linkPublic, showName: false, record: { wins: 0, losses: 0, draws: 0, recent: [] } })
const view = (over: Partial<FullReportView> = {}): FullReportView => ({ id: 'abc', mode: 'public', status: 'ready', game: 'chess', level: 'medium', day: '2026-11-29', body, playerName: null, owner: null, ...over })
const page = (v: FullReportView | PrivateReportView) => ({ view: v, origin: 'https://example.test' })
const privateView: PrivateReportView = { id: 'abc', mode: 'public', status: 'private', game: null, level: null, day: null, body: null, seed: null, playerName: null, owner: null }
const names = (meta: Array<Record<string, string>>) => meta.map((m) => m.property ?? m.name ?? 'title')

describe('which reports get a share image', () => {
  test('a finished report with its link on does', () => {
    const meta = reportHeadMeta(page(view()))
    expect(meta.find((m) => m.property === 'og:image')?.content).toBe('https://example.test/report-card/abc.png')
    expect(names(meta)).toContain('twitter:image')
    expect(meta.find((m) => m.title)?.title).toContain('Marlow')
  })

  test('a stranger on a private report gets no image and no personal words', () => {
    const meta = reportHeadMeta(page(privateView))
    expect(names(meta).filter((n) => /image|og:|twitter/.test(n))).toEqual([])
    expect(JSON.stringify(meta)).not.toMatch(/chess|Marlow|medium/i)
  })

  test('the player looking at their own report with the link turned off gets no image and no personal words either', () => {
    const meta = reportHeadMeta(page(view({ mode: 'owner', owner: owner(false) })))
    expect(names(meta).filter((n) => /image|og:|twitter/.test(n))).toEqual([])
    expect(JSON.stringify(meta)).not.toMatch(/chess|Marlow|medium/i)
    expect(meta.find((m) => m.name === 'robots')?.content).toBe('noindex, nofollow')
  })

  test('the player with the link on still gets one', () => {
    expect(reportShareable(view({ mode: 'owner', owner: owner(true) }))).toBe(true)
  })

  test('unfinished, rejected, and a logged win that was given up get none (the image route answers 404 for them)', () => {
    expect(reportShareable(view({ status: 'writing', body: null }))).toBe(false)
    expect(reportShareable(view({ status: 'rejected', body: null }))).toBe(false)
    expect(reportShareable(view({ status: 'resigned', body: { ...body, outcome: 'win' } }))).toBe(false)
    expect(reportShareable(view({ status: 'resigned', body: { ...body, outcome: 'loss' } }))).toBe(true)
    expect(reportShareable(view({ status: 'abandoned', body: { ...body, outcome: 'loss' } }))).toBe(true)
  })

  test('no page at all gives plain site meta', () => {
    expect(names(reportHeadMeta(undefined))).not.toContain('og:image')
  })
})
