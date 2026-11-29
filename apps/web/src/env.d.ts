declare global {
  /** The id of this build, compiled in by vite.config.ts and also written into /sw.js. */
  const __DUELWISE_BUILD__: string
  /** The day this build was made (YYYY-MM-DD), compiled in by vite.config.ts; the sitemap's lastmod. */
  const __DUELWISE_BUILD_DATE__: string
}

export {}
