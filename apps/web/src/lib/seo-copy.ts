import { PRODUCT, type GameId } from '@duelwise/core/src/product'
import { PAGE_SEO, type PageSeo } from './seo-pages'
import { gameBySlug } from './game-slug'

export { PAGE_SEO, type PageSeo }

/**
 * One map for every public page's search title and description, and for the plain-English words that
 * describe each game (the invented names say nothing on their own). Titles stay at 60 characters or
 * fewer and descriptions at 120 to 155; seo-copy.test.ts holds both limits and uniqueness.
 */
/** What the page head needs for a game; the longer words (H1, intro) live in seo-game.ts so only the game page loads them. */
export interface GameHead extends PageSeo {
  /** The plain words for what the game is, e.g. "air hockey vs AI". */
  descriptor: string
  /** Schema.org genre. */
  genre: string
}

const BRAND = PRODUCT.name

export const GAME_HEAD: Record<GameId, GameHead> = {
  chess: {
    descriptor: 'chess vs AI',
    title: `Play Chess vs AI, Four Levels, No Account | ${BRAND}`,
    description: 'Play chess against an AI that picks moves like real players of a rating band, from easy Pip to champion Sable. Free, in your browser, no account.',
    genre: 'Board game',
  },
  four: {
    descriptor: 'drop discs and line up four vs AI',
    title: `Four in a Row vs AI, Free Online Game | ${BRAND}`,
    description: 'Drop discs and line up four before the AI does. Four opponents from easy Pip to champion Sable, free in your browser, with no account needed.',
    genre: 'Strategy',
  },
  holdem: {
    descriptor: 'poker vs computer',
    title: `Heads-Up Hold'em Poker vs Computer | ${BRAND}`,
    description: "Play heads-up Texas hold'em poker against the computer for play chips. Four opponents from easy Pip to champion Sable. Free, no sign up, no real money.",
    genre: 'Card game',
  },
  word: {
    descriptor: 'word guess game vs AI',
    title: `Word Duel: 1v1 Word Guess Game vs AI | ${BRAND}`,
    description: 'A 1v1 word guess game against an AI. You both chase the same hidden five-letter word with six guesses each. Free in your browser, no account needed.',
    genre: 'Word game',
  },
  fighter: {
    descriptor: 'fighting game vs AI',
    title: `Tinderbox: 1v1 Fighting Game vs CPU | ${BRAND}`,
    description: 'Tinderbox is a free 1v1 fighting game in your browser. Win a best of three against a CPU fighter, from easy Pip to champion Sable. Desktop and touch.',
    genre: 'Fighting game',
  },
  arena: {
    descriptor: '1v1 shooter vs bots',
    title: `Coldstore: 1v1 Shooter vs Bots in Browser | ${BRAND}`,
    description: 'Coldstore is a free 1v1 first-person shooter in your browser. Buy gear each round and outshoot an AI bot, from easy Pip to champion Sable. Desktop only.',
    genre: 'First-person shooter',
  },
  fleet: {
    descriptor: 'sea battle game vs AI',
    title: `Stormglass: Sea Battle Game vs AI | ${BRAND}`,
    description: 'Hide your fleet, then hunt the AI fleet square by square in Stormglass, a free sea battle game for your browser. Four opponents, no account needed.',
    genre: 'Strategy',
  },
  slack: {
    descriptor: 'reversi style game vs AI',
    title: `Crosscurrent: Reversi Style Game vs AI | ${BRAND}`,
    description: 'Flip lines of discs and finish with more than the AI in Crosscurrent, a free reversi style game. Four opponents, easy to champion, in your browser.',
    genre: 'Board game',
  },
  penalty: {
    descriptor: 'penalty shootout vs AI',
    title: `Twelve Yards: Penalty Shootout vs AI | ${BRAND}`,
    description: 'Take and save penalties against an AI in Twelve Yards, a free penalty shootout game. Five kicks each, then sudden death. Four opponents, no account.',
    genre: 'Sports game',
  },
  puck: {
    descriptor: 'air hockey vs AI',
    title: `Glasscut: Air Hockey vs Computer, Free | ${BRAND}`,
    description: 'Play free air hockey against the computer in your browser. Glasscut has four AI opponents, from easy Pip to champion Sable. First to seven goals wins.',
    genre: 'Sports game',
  },
}

function agentSeo(id: GameId): PageSeo {
  const name = PRODUCT.games[id].displayName
  return {
    title: `${name} AI: How Strong Is It? | ${BRAND}`,
    description: `How strong the ${name} AI is at each of its four levels, measured against real players, with its training history and every version change.`,
  }
}

function boardSeo(id: GameId): PageSeo {
  const name = PRODUCT.games[id].displayName
  return {
    title: `${name} Leaderboard, Top Players vs AI | ${BRAND}`,
    description: `The ${name} board: who has beaten Pip, Marlow, Vesper and Sable lately, plus player ratings for the games where matches are rated.`,
  }
}

/** The title and description for a public path, or null when the path has none. */
export function seoFor(path: string): PageSeo | null {
  if (path === '/') return PAGE_SEO.home
  const fixed: Record<string, PageSeo> = { '/play': PAGE_SEO.play, '/ai': PAGE_SEO.ai, '/privacy': PAGE_SEO.privacy, '/terms': PAGE_SEO.terms }
  if (fixed[path]) return fixed[path]!
  const m = /^\/(play|agents|leaderboard)\/([^/]+)$/.exec(path)
  const id = m ? gameBySlug(m[2]!) : null
  if (!m || !id) return null
  if (m[1] === 'play') return GAME_HEAD[id]
  return m[1] === 'agents' ? agentSeo(id) : boardSeo(id)
}

/** Every page the sitemap lists and search engines may index. */
export function indexablePaths(): string[] {
  const games = Object.values(PRODUCT.games).map((g) => g.slug)
  return ['/', '/play', '/ai', '/privacy', '/terms', ...games.flatMap((s) => [`/play/${s}`, `/agents/${s}`, `/leaderboard/${s}`])]
}

/** A route under any of these is a private, per-person or tool page: noindex, and never in the sitemap. */
export const NOINDEX_PREFIXES = ['/signin', '/settings', '/owner', '/report', '/report-card', '/c', '/f', '/friends', '/dev', '/api'] as const

export function isNoindexPath(path: string): boolean {
  return NOINDEX_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))
}
