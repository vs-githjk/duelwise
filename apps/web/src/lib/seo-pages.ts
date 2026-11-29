import { PRODUCT, gameCountWord } from '@duelwise/core/src/product'

/** The title and description every public page carries. Kept apart from the per-game copy so the home page does not load the game words. */
export interface PageSeo {
  title: string
  description: string
}

const BRAND = PRODUCT.name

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

