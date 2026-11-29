import { createFileRoute } from '@tanstack/react-router'
import { sitemapXml } from '../lib/sitemap'

// Built from PRODUCT on every request (cheap, no database), dated with the build day (vite.config.ts), so a new game is listed without editing a file.
export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: () =>
        new Response(sitemapXml(typeof __DUELWISE_BUILD_DATE__ === 'string' ? __DUELWISE_BUILD_DATE__ : new Date().toISOString().slice(0, 10)), {
          headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
        }),
    },
  },
})
