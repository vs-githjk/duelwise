import { createStart } from '@tanstack/react-start'
import { canonicalHostMiddleware } from './server/canonical-host'
import { safeErrorsMiddleware } from './server/safe-errors'

export const startInstance = createStart(() => ({
  // The redirect only ever runs on the server; the browser build leaves it out.
  requestMiddleware: import.meta.env.SSR ? [canonicalHostMiddleware] : [],
  functionMiddleware: [safeErrorsMiddleware],
}))
