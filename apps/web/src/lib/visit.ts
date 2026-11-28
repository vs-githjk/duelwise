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
  const data = { referrer: document.referrer || undefined, utmSource: q.get('utm_source') ?? undefined, utmCampaign: q.get('utm_campaign') ?? undefined, path: window.location.pathname }
  const go = () => void import('../server/visit-fns').then(({ sendVisit }) => sendVisit({ data })).catch(() => {})
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback
  if (idle) idle(go, { timeout: 4000 })
  else window.setTimeout(go, 1500)
}
