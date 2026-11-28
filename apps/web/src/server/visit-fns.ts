import { createServerFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { getServerDb } from './server-db'
import { isTestRequest } from './traffic'
import { recordVisit, type VisitInput } from './visits'

/** One count-only visit from the page (see visits.ts). Answers nothing the page needs; a failure is silent. */
export const sendVisit = createServerFn({ method: 'POST' })
  .validator((d: unknown): VisitInput => (typeof d === 'object' && d !== null ? (d as VisitInput) : {}))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { db } = await getServerDb()
    await recordVisit(db, data, { userAgent: getRequestHeader('user-agent'), isTest: isTestRequest({ userAgent: getRequestHeader('user-agent'), cookie: getRequestHeader('cookie'), testHeader: getRequestHeader('x-dw-test') }) })
    return { ok: true }
  })
