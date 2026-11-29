import { PRODUCT, gameCountWord, type GameId } from '@duelwise/core/src/product'

/**
 * One map for every public page's search title and description, and for the plain-English words that
 * describe each game (the invented names say nothing on their own). Titles stay at 60 characters or
 * fewer and descriptions at 120 to 155; seo-copy.test.ts holds both limits and uniqueness.
 */
export interface PageSeo {
  title: string
  description: string
}

export interface GameSeo extends PageSeo {
  /** The plain words for what the game is, e.g. "air hockey". */
  descriptor: string
  /** The page's single H1. */
  h1: string
  /** Two or three sentences, shown in the About section and used by the structured data. */
  intro: string
  /** Schema.org genre. */
  genre: string
}

const BRAND = PRODUCT.name

/** The registry's slug lookup, repeated here so plain Bun tests can import this file (the registry needs Vite's glob). */
function gameBySlug(slug: string): GameId | null {
  for (const [id, cfg] of Object.entries(PRODUCT.games)) if (cfg.slug === slug) return id as GameId
  return null
}

export const GAME_SEO: Record<GameId, GameSeo> = {
  chess: {
    descriptor: 'chess vs AI',
    h1: 'Chess vs AI: play four levels of opponent',
    title: `Play Chess vs AI, Four Levels, No Account | ${BRAND}`,
    description: 'Play chess against an AI that picks moves like real players of a rating band, from easy Pip to champion Sable. Free, in your browser, no account.',
    intro: 'Chess against four AI opponents, each one tuned to play like players of a different strength. Start with Pip and work up to Sable. A match runs in your browser, and you do not need an account to play.',
    genre: 'Board game',
  },
  four: {
    descriptor: 'drop discs and line up four vs AI',
    h1: 'Four in a Row vs AI: drop discs, line up four',
    title: `Four in a Row vs AI, Free Online Game | ${BRAND}`,
    description: 'Drop discs and line up four before the AI does. Four opponents from easy Pip to champion Sable, free in your browser, with no account needed.',
    intro: 'Take turns dropping discs into a seven column grid and line up four of yours across, up and down or diagonally. Four AI opponents wait, each stronger than the last. It is free and runs in your browser.',
    genre: 'Strategy',
  },
  holdem: {
    descriptor: 'poker vs computer',
    h1: "Heads-Up Hold'em: poker vs computer",
    title: `Heads-Up Hold'em Poker vs Computer | ${BRAND}`,
    description: "Play heads-up Texas hold'em poker against the computer for play chips. Four opponents from easy Pip to champion Sable. Free, no sign up, no real money.",
    intro: "One on one Texas hold'em against an AI opponent, played for play chips only. Choose a short or longer match, and bluff, call or fold your way past Pip, Marlow, Vesper and Sable. Nothing here involves real money.",
    genre: 'Card game',
  },
  word: {
    descriptor: 'word guess game vs AI',
    h1: 'Word Duel: word guess game vs AI',
    title: `Word Duel: 1v1 Word Guess Game vs AI | ${BRAND}`,
    description: 'A 1v1 word guess game against an AI. You both chase the same hidden five-letter word with six guesses each. Free in your browser, no account needed.',
    intro: 'You and an AI opponent race to solve the same hidden five-letter word, with six guesses each. You see the markers on its guesses but never its letters. Four opponents wait, from careless Pip to sharp Sable.',
    genre: 'Word game',
  },
  fighter: {
    descriptor: 'fighting game vs AI',
    h1: 'Tinderbox: 1v1 fighting game vs AI',
    title: `Tinderbox: 1v1 Fighting Game vs CPU | ${BRAND}`,
    description: 'Tinderbox is a free 1v1 fighting game in your browser. Win a best of three against a CPU fighter, from easy Pip to champion Sable. Desktop and touch.',
    intro: 'A two dimensional fighting game where you win a best of three against an AI fighter. Move, jump, crouch, strike and throw, and learn when each opponent leaves a gap. It runs in your browser on desktop.',
    genre: 'Fighting game',
  },
  arena: {
    descriptor: '1v1 shooter vs bots',
    h1: 'Coldstore: 1v1 shooter vs AI bots',
    title: `Coldstore: 1v1 Shooter vs Bots in Browser | ${BRAND}`,
    description: 'Coldstore is a free 1v1 first-person shooter in your browser. Buy gear each round and outshoot an AI bot, from easy Pip to champion Sable. Desktop only.',
    intro: 'A first-person shooter played one on one against an AI bot. Buy equipment at the start of each round, use cover, and win more rounds than your opponent. It runs in your browser and is built for desktop play.',
    genre: 'First-person shooter',
  },
  fleet: {
    descriptor: 'sea battle game vs AI',
    h1: 'Stormglass: sea battle game vs AI',
    title: `Stormglass: Sea Battle Game vs AI | ${BRAND}`,
    description: 'Hide your fleet, then hunt the AI fleet square by square in Stormglass, a free sea battle game for your browser. Four opponents, no account needed.',
    intro: 'Place five ships on a grid, then take turns firing at the other fleet until one side is sunk. The opponent cannot see your ships and you cannot see theirs. Four AI opponents wait, each with its own way of hunting.',
    genre: 'Strategy',
  },
  slack: {
    descriptor: 'reversi style game vs AI',
    h1: 'Crosscurrent: reversi style game vs AI',
    title: `Crosscurrent: Reversi Style Game vs AI | ${BRAND}`,
    description: 'Flip lines of discs and finish with more than the AI in Crosscurrent, a free reversi style game. Four opponents, easy to champion, in your browser.',
    intro: 'A reversi style board game: place a disc so that a line of your opponent’s discs ends in one of yours, and every disc in the line flips. Corners are gold and edges are hard to flip. Four AI opponents wait.',
    genre: 'Board game',
  },
  penalty: {
    descriptor: 'penalty shootout vs AI',
    h1: 'Twelve Yards: penalty shootout vs AI',
    title: `Twelve Yards: Penalty Shootout vs AI | ${BRAND}`,
    description: 'Take and save penalties against an AI in Twelve Yards, a free penalty shootout game. Five kicks each, then sudden death. Four opponents, no account.',
    intro: 'A penalty shootout of five kicks each, then sudden death if it is level. You choose where to shoot or which way to dive at the same moment as your opponent, so nobody sees the other pick first. Habits get read, so mix it up.',
    genre: 'Sports game',
  },
  puck: {
    descriptor: 'air hockey vs AI',
    h1: 'Glasscut: air hockey vs AI',
    title: `Glasscut: Air Hockey vs Computer, Free | ${BRAND}`,
    description: 'Play free air hockey against the computer in your browser. Glasscut has four AI opponents, from easy Pip to champion Sable. First to seven goals wins.',
    intro: 'A fast table game of air hockey against an AI opponent. Slide your mallet, hit the puck into the other end, and be first to seven goals. It works with a mouse or a finger and needs no account.',
    genre: 'Sports game',
  },
}

export function gameSeo(id: GameId): GameSeo {
  return GAME_SEO[id]
}

/** The non-game pages. */
export const PAGE_SEO = {
  home: {
    title: `${BRAND}: Free 1v1 Games vs AI, Chess, Poker, Four in a Row`,
    description: `${gameCountWord()} games against four AI opponents, from easy Pip to champion Sable. Free chess, poker, air hockey and more, no account needed.`,
  },
  play: {
    title: `All ${gameCountWord()} Games vs AI, Free | ${BRAND}`,
    description: 'Pick a game and play it against an AI: chess, four in a row, poker, air hockey, a sea battle, a fighting game and more. Free, no sign up required.',
  },
  ai: {
    title: `How the AI Opponents Learn and Play | ${BRAND}`,
    description: 'How the four Duelwise opponents are built and tested: what each one learns from, how its strength is measured, and what it can and cannot do.',
  },
  privacy: {
    title: `Privacy Policy | ${BRAND}`,
    description: 'What Duelwise stores when you play, what it never collects, how match data helps train the AI opponents, and how to ask for your data to be removed.',
  },
  terms: {
    title: `Terms of Use | ${BRAND}`,
    description: 'The short terms for playing Duelwise: play chips have no cash value, how matches and ratings are kept, and what we ask of players.',
  },
} satisfies Record<string, PageSeo>

const AGENT_QUESTION: Record<GameId, string> = {
  chess: 'How strong is the Chess AI?',
  four: 'How strong is the Four in a Row AI?',
  holdem: "How strong is the Heads-Up Hold'em AI?",
  word: 'How strong is the Word Duel AI?',
  fighter: 'How strong is the Tinderbox AI?',
  arena: 'How strong is the Coldstore AI?',
  fleet: 'How strong is the Stormglass AI?',
  slack: 'How strong is the Crosscurrent AI?',
  penalty: 'How strong is the Twelve Yards AI?',
  puck: 'How strong is the Glasscut AI?',
}

/** The question an /agents page answers first. */
export function agentQuestion(id: GameId): string {
  return AGENT_QUESTION[id]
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
  if (m[1] === 'play') return GAME_SEO[id]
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
