import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import { NotFound } from './components/NotFound'
import { RouteError } from './components/ErrorBoundary'
import { initSentry } from './lib/sentry'

export function getRouter() {
  if (typeof window !== 'undefined') initSentry()
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
    // No router-wide pending component: on a page that holds a live match (a friend room) a slow re-check would swap the match out
    // for the bar and drop its connection. The game list opts in itself (routes/play/index.tsx).
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
