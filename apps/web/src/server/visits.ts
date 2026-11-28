import type { PgDatabase } from 'drizzle-orm/pg-core'
import { PRODUCT } from '@duelwise/core/src/product'
import * as schema from '../db/schema'
import { deviceClass } from './telemetry'

type Db = PgDatabase<any, typeof schema>

/**
 * Where visits come from, for the owner's "Where players come from" card. One count-only event per browser visit: the source, an
 * optional campaign tag, the first page and a device class. No player code, cookie, IP address or browser string is kept, so a
 * visit can never be tied to a person or to their matches.
 */

/** Hosts the site itself is served from; a referrer from one of these is a page change, not an arrival. */
const OWN_HOSTS = /(^|\.)duelwise\.app$|^localhost$|^127\.0\.0\.1$/

/** A country or generic ending: .com, .de, .co.uk, .com.au. Strict, so mail.google.com or google.example.org never match. */
const TLD = '(com|[a-z]{2,3}|co\\.[a-z]{2}|com\\.[a-z]{2})'

/** Known referrer hosts, folded to one source name each. Anything else keeps its host (www. dropped). */
const HOST_SOURCES: Array<[RegExp, string]> = [
  [new RegExp(`^(www\\.)?google\\.${TLD}$`), 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)search\.yahoo\.com$|(^|\.)yahoo\.com$/, 'yahoo'],
  [new RegExp(`^([a-z]{2}\\.|www\\.)?pinterest\\.${TLD}$|^pin\\.it$`), 'pinterest'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  [/^t\.co$|(^|\.)x\.com$|(^|\.)twitter\.com$/, 'x'],
  [/(^|\.)facebook\.com$|^fb\.me$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'linkedin'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'youtube'],
  [/(^|\.)discord(app)?\.com$/, 'discord'],
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, 'chatgpt'],
  [/(^|\.)perplexity\.ai$/, 'perplexity'],
]

/** A tag from a link: lower case, letters, digits, dot, dash and underscore only, at most 40 characters. Anything else is dropped. */
export function cleanTag(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 60) return null
  const t = raw.trim().toLowerCase().replace(/\s+/g, '-')
  if (!t || t.length > 40 || !/^[a-z0-9._-]+$/.test(t)) return null
  // A player code in a link (pl_ and 8 hex digits) would tie a visit to a player, so it is never kept.
  if (/pl_[0-9a-f]{8}/.test(t)) return null
  return t
}

function hostOf(referrer: unknown): string | null {
  if (typeof referrer !== 'string' || referrer.length > 2000) return null
  try {
    const u = new URL(referrer)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return u.hostname.toLowerCase().replace(/\.$/, '')
  } catch {
    return null
  }
}

/** Game slugs, the only second part of a path that is kept. */
const SLUGS = new Set(Object.values(PRODUCT.games).map((g) => g.slug))
/** First parts of a path whose second part is a game slug. Every other path keeps its first part only, so a report id or an invite code is never stored. */
const BY_GAME = new Set(['play', 'leaderboard', 'agents'])

/** The first page of a visit, reduced to what cannot name anyone: /play/glasscut, /report (never the report's id), or / . Null when it is not a site path. */
export function cleanPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.length > 300) return null
  const parts = raw.split(/[?#]/)[0]!.split('/').filter(Boolean)
  const first = parts[0]?.toLowerCase()
  if (!first) return '/'
  if (!/^[a-z0-9-]{1,30}$/.test(first)) return null
  const second = parts[1]?.toLowerCase()
  return BY_GAME.has(first) && second && SLUGS.has(second) ? `/${first}/${second}` : `/${first}`
}

export interface VisitSource {
  /** 'google', 'pinterest', a link's utm_source ('friend-sam'), another site's host, or 'direct'. */
  source: string
  /** The link's utm_campaign, when it has one. */
  campaign: string | null
}

/**
 * The source of one arrival. A tagged link (utm_source) wins, so a friend's Pinterest link counts as theirs; otherwise the referrer's
 * site; no referrer is 'direct'. Null for a page change inside the site, which is not an arrival.
 */
export function sourceOf(input: { referrer?: unknown; utmSource?: unknown; utmCampaign?: unknown }): VisitSource | null {
  const campaign = cleanTag(input.utmCampaign)
  const tagged = cleanTag(input.utmSource)
  const host = hostOf(input.referrer)
  if (tagged) return { source: tagged, campaign }
  if (host && OWN_HOSTS.test(host)) return null
  if (!host) return { source: 'direct', campaign }
  const known = HOST_SOURCES.find(([re]) => re.test(host))
  // An address with no name (an IP) is never stored as written.
  const named = /^[\d.]+$/.test(host) || host.includes(':') ? null : cleanTag(host.replace(/^www\./, ''))
  return { source: known ? known[1] : (named ?? 'other'), campaign }
}

/** Crawlers, link previews and headless browsers are not visitors. */
export function isBot(userAgent: string | null | undefined): boolean {
  const ua = userAgent ?? ''
  if (!ua) return true
  return /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|headless|phantom|lighthouse|pingdom|curl|wget|python|node-fetch|axios/i.test(ua)
}

export interface VisitInput {
  referrer?: unknown
  utmSource?: unknown
  utmCampaign?: unknown
  path?: unknown
}

/**
 * Stores one visit. Writes nothing for a bot, an automated test request, a page change inside the site or a malformed path, and never
 * throws (a lost count must never break a page).
 */
export async function recordVisit(db: Db, input: VisitInput, req: { userAgent: string | null | undefined; isTest: boolean }, now: Date = new Date()): Promise<boolean> {
  if (req.isTest || isBot(req.userAgent)) return false
  const src = sourceOf(input)
  const path = cleanPath(input.path)
  if (!src || !path) return false
  try {
    await db.insert(schema.telemetryEvent).values({
      id: crypto.randomUUID(),
      at: now,
      kind: 'site_visit',
      matchId: `visit:${crypto.randomUUID()}`,
      game: 'site',
      level: src.source,
      persona: src.campaign ?? '',
      device: deviceClass(req.userAgent),
      reason: path,
      trainingBasis: PRODUCT.trainingDataBasis,
      optedOut: true,
      playerRef: 'visit',
      playerKind: 'visit',
    })
    return true
  } catch (err) {
    console.error('visit write failed', err instanceof Error ? err.message : err)
    return false
  }
}
