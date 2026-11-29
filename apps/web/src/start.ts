import { createStart } from '@tanstack/react-start'
import { canonicalHostMiddleware } from './server/canonical-host'
import { safeErrorsMiddleware } from './server/safe-errors'

export const startInstance = createStart(() => ({
  requestMiddleware: [canonicalHostMiddleware],
  functionMiddleware: [safeErrorsMiddleware],
}))
