import type { GameId } from '@duelwise/core/src/product'
import { GAME_HEAD, type GameHead } from './seo-copy'

export interface GameSeo extends GameHead {
  /** The page's single H1. */
  h1: string
  /** Two or three sentences, shown in the About section. */
  intro: string
}

const GAME_TEXT: Record<GameId, { h1: string; intro: string }> = {
  chess: {
    h1: 'Chess vs AI: play four levels of opponent',
    intro: 'Chess against four AI opponents, each one tuned to play like players of a different strength. Start with Pip and work up to Sable. A match runs in your browser, and you do not need an account to play.',
  },
  four: {
    h1: 'Four in a Row vs AI: drop discs, line up four',
    intro: 'Take turns dropping discs into a seven column grid and line up four of yours across, up and down or diagonally. Four AI opponents wait, each stronger than the last. It is free and runs in your browser.',
  },
  holdem: {
    h1: "Heads-Up Hold'em: poker vs computer",
    intro: "One on one Texas hold'em against an AI opponent, played for play chips only. Choose a short or longer match, and bluff, call or fold your way past Pip, Marlow, Vesper and Sable. Nothing here involves real money.",
  },
  word: {
    h1: 'Word Duel: word guess game vs AI',
    intro: 'You and an AI opponent race to solve the same hidden five-letter word, with six guesses each. You see the markers on its guesses but never its letters. Four opponents wait, from careless Pip to sharp Sable.',
  },
  fighter: {
    h1: 'Tinderbox: 1v1 fighting game vs AI',
    intro: 'A two dimensional fighting game where you win a best of three against an AI fighter. Move, jump, crouch, strike and throw, and learn when each opponent leaves a gap. It runs in your browser on a phone or a desktop: touch controls on a phone, keyboard on desktop.',
  },
  arena: {
    h1: 'Coldstore: 1v1 shooter vs AI bots',
    intro: 'A first-person shooter played one on one against an AI bot. Buy equipment at the start of each round, use cover, and win more rounds than your opponent. It runs in your browser on a phone, turned sideways with touch controls, or on desktop with keyboard and mouse.',
  },
  fleet: {
    h1: 'Stormglass: sea battle game vs AI',
    intro: 'Place five ships on a grid, then take turns firing at the other fleet until one side is sunk. The opponent cannot see your ships and you cannot see theirs. Four AI opponents wait, each with its own way of hunting.',
  },
  slack: {
    h1: 'Crosscurrent: reversi style game vs AI',
    intro: 'A reversi style board game: place a disc so that a line of your opponent’s discs ends in one of yours, and every disc in the line flips. Corners are gold and edges are hard to flip. Four AI opponents wait.',
  },
  penalty: {
    h1: 'Twelve Yards: penalty shootout vs AI',
    intro: 'A penalty shootout of five kicks each, then sudden death if it is level. You choose where to shoot or which way to dive at the same moment as your opponent, so nobody sees the other pick first. Habits get read, so mix it up.',
  },
  puck: {
    h1: 'Glasscut: air hockey vs AI',
    intro: 'A fast table game of air hockey against an AI opponent. Slide your mallet, hit the puck into the other end, and be first to seven goals. It works with a mouse or a finger and needs no account.',
  },
}

/** Everything the game page says about a game. Loaded with the page, not with the site's first script. */
export function gameSeo(id: GameId): GameSeo {
  return { ...GAME_HEAD[id], ...GAME_TEXT[id] }
}
