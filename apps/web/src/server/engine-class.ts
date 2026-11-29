export type EngineClass = 'webkit' | 'blink' | 'gecko' | 'unknown'

/**
 * The rendering engine behind a browser string, and nothing else: the one thing a Glasscut mismatch log needs to tell a WebKit float quirk from a V8 one.
 * The string is read once here and dropped, like deviceClass (telemetry.ts); it is never logged or stored. Every iPhone and iPad browser is WebKit, whatever its name.
 */
export function engineClass(userAgent: string | null | undefined): EngineClass {
  const ua = userAgent ?? ''
  if (/iPhone|iPad|iPod/i.test(ua)) return 'webkit'
  if (/Firefox\//i.test(ua)) return 'gecko'
  if (/Chrome\/|Chromium\/|Edg\/|OPR\//i.test(ua)) return 'blink'
  if (/AppleWebKit\/.*Safari\//i.test(ua)) return 'webkit'
  return 'unknown'
}
