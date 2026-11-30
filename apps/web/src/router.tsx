import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import { NotFound } from './components/NotFound'
import { RouteError } from './components/ErrorBoundary'
import { PendingBar } from './components/PendingBar'
import { initSentry } from './lib/sentry'

export function getRouter() {
  if (typeof window !== 'undefined') initSentry()
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
    // A page that takes more than 300 ms to load shows a slim bar and "Loading", so a tap on a weak link never looks dead.
    defaultPendingComponent: PendingBar,
    defaultPendingMs: 300,
    defaultPendingMinMs: 300,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
