/**
 * Tells the server once per browser visit where it came from (see server/visits.ts): the referring site, the link's utm_source and
 * utm_campaign, and the first page. A visit is one tab session; a reload or a page change inside the site sends nothing more.
 * It waits for the page to be idle and never retries: a lost count is fine, a slower page is not.
 */
const KEY = 'duelwise.visit-sent'

export function sendVisitOnce(): void {
  if (typeof window === 'undefined') return
  try {
    if (window.sessionStorage.getItem(KEY)) return
    window.sessionStorage.setItem(KEY, '1')
  } catch {
    return
  }
  const q = new URLSearchParams(window.location.search)
  // Only the referring site's origin and the first two parts of the path leave the browser; the server keeps less still (visits.ts).
  let referrer: string | undefined
  try {
    referrer = document.referrer ? new URL(document.referrer).origin : undefined
  } catch {
    referrer = undefined
  }
  // A game page keeps its game (/play/glasscut); any other page sends its first part only, so a report id or an invite code never leaves.
  const parts = window.location.pathname.split('/').filter(Boolean)
  const path = '/' + (['play', 'leaderboard', 'agents'].includes(parts[0] ?? '') ? parts.slice(0, 2) : parts.slice(0, 1)).join('/')
  const data = { referrer, utmSource: q.get('utm_source') ?? undefined, utmCampaign: q.get('utm_campaign') ?? undefined, path }
  const go = () => void import('../server/visit-fns').then(({ sendVisit }) => sendVisit({ data })).catch(() => {})
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback
  if (idle) idle(go, { timeout: 4000 })
  else window.setTimeout(go, 1500)
}
