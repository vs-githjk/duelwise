import { SITE_ORIGIN } from './site-meta'
import { indexablePaths } from './seo-copy'

/** The sitemap, built from the product's page list so a new game is in it the day it ships. `lastmod` is the build date. */
export function sitemapXml(lastmod: string): string {
  const urls = indexablePaths()
    .map((p) => `  <url><loc>${SITE_ORIGIN}${p === '/' ? '' : p}</loc><lastmod>${lastmod}</lastmod></url>`)
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}
