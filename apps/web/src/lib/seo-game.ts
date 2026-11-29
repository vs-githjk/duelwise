import type { GameId } from '@duelwise/core/src/product'
import { GAME_HEAD, type GameHead } from './seo-copy'

export interface GameSeo extends GameHead {
  /** The page's single H1. */
  h1: string
  /** Two or three sentences, shown in the About section. */
  intro: string
  /** What each of the four levels is like to play against, from the persona and level data. */
  levels: string
  /** Two short strategy notes. */
  strategy: string[]
}

/** The same on every game page: what sets the site apart, in claims the site already makes elsewhere. */
export const WHY_PLAY = 'Duelwise is free and needs no account: pick a game and play. The four opponents are the same four characters in every game, so Pip, Marlow, Vesper and Sable give you a ladder of difficulty you can learn. Each opponent\'s strength is measured and shown on its AI page, and a level that has not passed the strength test is labelled Practice instead of being sold as hard.'

const GAME_TEXT: Record<GameId, { h1: string; intro: string; levels: string; strategy: string[] }> = {
  chess: {
    h1: 'Chess vs AI: play four levels of opponent',
    intro: 'Chess against four AI opponents, each one tuned to play like players of a different strength. Start with Pip and work up to Sable. A match runs in your browser, and you do not need an account to play.',
    levels: 'Pip plays like players in the lowest rating band on Lichess, so its mistakes are the ordinary ones and never wild. Marlow plays like the middle band, drawing from the full spread of moves real players choose, but it will not hang a piece. Vesper picks from what a top band player would most likely play, always takes a mate it sees, and will not repeat a position it is winning. Sable is different in kind: it searches ahead with a learned position evaluator inside a fixed search budget, so it calculates where the others imitate.',
    strategy: [
      'Before every move, ask what the last move attacks and what it threatens against your king. Marlow and Vesper skip moves that hang material, so a trap that only wins a piece in one move rarely works against them.',
      'Aim for a lasting advantage instead: a safer king, a more active piece, a pawn that cannot be stopped. Each match gives you White or Black at random, so be ready to defend as well as attack.',
    ],
  },
  four: {
    h1: 'Four in a Row vs AI: drop discs, line up four',
    intro: 'Take turns dropping discs into a seven column grid and line up four of yours across, up and down or diagonally. Four AI opponents wait, each stronger than the last. It is free and runs in your browser.',
    levels: 'Pip plays a learned policy with a little randomness and only a very short look-ahead, so it misses plans that take more than a move or two. Marlow keeps some randomness but always takes a win or blocks a threat it can see coming. Vesper looks further ahead than Marlow before each move. Sable runs the deepest search on the site, within about a second and a half, so it is the level where a small slip usually decides the game.',
    strategy: [
      'Watch for a line your opponent can complete next turn, and look at the cell above each column before you drop. A disc that lets them play on top of it can hand them a win.',
      'Try to build two threats at once. Marlow and the levels above will block a single threat, but one disc cannot block two. Each match decides at random whether you drop first or second, and a full board with no line is a draw.',
    ],
  },
  holdem: {
    h1: "Heads-Up Hold'em: poker vs computer",
    intro: "One on one Texas hold'em against an AI opponent, played for play chips only. Choose a short or longer match, and bluff, call or fold your way past Pip, Marlow, Vesper and Sable. Nothing here involves real money.",
    levels: 'Pip calls often and raises cautiously, so it rarely folds and rarely bets big. Marlow also calls often, but it avoids going all in with weaker starting hands. Vesper mixes its bets and protects strong starting hands. Sable mixes its choices too and protects strong starting hands, which makes its bets harder to read than the other three.',
    strategy: [
      'Every hand starts with 100 chips each, and if a player loses all 100 in one hand the match ends at once and that player loses. Size your bets knowing that one big mistake can finish the whole match.',
      'You can fold when the cost of staying in is too high, and a fold costs far less than a call you regret. Choose 5, 10, 15 or 30 hands before you start; a shorter match leaves less time to recover from one bad hand.',
    ],
  },
  word: {
    h1: 'Word Duel: word guess game vs AI',
    intro: 'You and an AI opponent race to solve the same hidden five-letter word, with six guesses each. You see the markers on its guesses but never its letters. Four opponents wait, from careless Pip to sharp Sable.',
    levels: 'Pip guesses any word that fits what it knows and sometimes overlooks a clue. Marlow guesses the most common word that fits every clue. Vesper picks the guess from the remaining candidates that splits them best, so each guess teaches it as much as possible. Sable looks one further guess ahead and chooses from every allowed word, even ones that cannot be the answer.',
    strategy: [
      'Use the markers carefully: a green dot is the right letter in the right spot, a yellow ring means the letter is in the word elsewhere, and a grey dash means no remaining match. Repeated letters are counted, so a second copy of a letter can be grey even when the first is green.',
      "You see your opponent's markers but not their letters, which tells you how close they are. If they are far ahead, a safe guess may not be enough; if you both solve in the same round, it is a draw.",
    ],
  },
  fighter: {
    h1: 'Tinderbox: 1v1 fighting game vs AI',
    intro: 'A two dimensional fighting game where you win a best of three against an AI fighter. Move, jump, crouch, strike and throw, and learn when each opponent leaves a gap. It runs in your browser on a phone or a desktop: touch controls on a phone, keyboard on desktop.',
    levels: 'Pip fights in short strings, blocks late and never punishes a mistake, so it is a good place to learn the controls. Marlow anti-airs on reaction, which makes jumping in risky, but it drops long combos. Vesper punishes whiffed attacks and lands full combos when it counter hits you. Sable reacts at the minimum delay the site allows and still blocks like a person, so every habit you have gets answered.',
    strategy: [
      'Keep an eye on the clock and your health. A round ends when health runs out or time does, and at time out the player with more health wins the round, so a small lead can be defended.',
      'Against the levels that punish, do not swing at air. A missed attack is exactly what Vesper looks for. On a phone, hold the device sideways: the left stick moves, jumps and crouches, and the buttons on the right attack.',
    ],
  },
  arena: {
    h1: 'Coldstore: 1v1 shooter vs AI bots',
    intro: 'A first-person shooter played one on one against an AI bot. Buy equipment at the start of each round, use cover, and win more rounds than your opponent. It runs in your browser on a phone, turned sideways with touch controls, or on desktop with keyboard and mouse.',
    levels: 'Pip walks open lanes and aims after you do, so you can win the first shot by being ready. Marlow plays like Pip but reacts faster and turns quicker. Vesper pre-aims the common peeks and wins first contact, so it punishes predictable routes. Sable counter-aims quickly at any range, which leaves cover and timing as your best tools.',
    strategy: [
      'Buy your equipment at the start of each round, and use cover to stay alive while you reload. The match ends at seven round wins or after 13 rounds, and at time out the player with more health wins the round.',
      'Change your angles. Vesper expects the common peeks, so peek from somewhere else or wait for it to come to you. On a phone, turn the device sideways: the left stick moves, you drag the right side to aim, and you hold Fire to shoot.',
    ],
  },
  fleet: {
    h1: 'Stormglass: sea battle game vs AI',
    intro: 'Place five ships on a grid, then take turns firing at the other fleet until one side is sunk. The opponent cannot see your ships and you cannot see theirs. Four AI opponents wait, each with its own way of hunting.',
    levels: 'Pip hunts every other square and follows up a hit only some of the time, so a damaged ship can survive it. Marlow hunts where ships fit best but still follows up a hit only about half the time. Vesper hunts where ships fit best, then works around a hit. Sable fires at the most likely square every time, whether it is hunting or finishing, so it never picks a square it rates less likely.',
    strategy: [
      'Place five ships of length 5, 4, 3, 3 and 2, and spread them out. The smallest ship hides in the gaps you have not checked, so when it is the last one left, search the squares between your earlier misses.',
      'A flame means a hit and a grey dot a miss. The fleet tally shows which enemy ships are still afloat, so use it to decide which size of ship you are hunting. In a counted match the server keeps the enemy fleet, so nobody can see it early.',
    ],
  },
  slack: {
    h1: 'Crosscurrent: reversi style game vs AI',
    intro: 'A reversi style board game: place a disc so that a line of your opponent’s discs ends in one of yours, and every disc in the line flips. Corners are gold and edges are hard to flip. Four AI opponents wait.',
    levels: "Pip grabs the most discs it can and loves a corner, so it plays greedily. Marlow knows which squares matter and looks a short way ahead. Vesper looks a few moves ahead and limits your options. Sable looks furthest ahead and works out the endgame exactly when it can, so the last few moves are where it is hardest to beat.",
    strategy: [
      'Flipping the most discs is rarely the best move. Giving your opponent few cells to play often is, because a player with no legal move must pass. Corners can never be flipped and edges are hard to flip, so aim for them.',
      'A ring marks each cell where you may place, and small dots show the discs that would flip. Look at what your move opens up for the other side before you play. Each match gives you the dark or the pale discs at random.',
    ],
  },
  penalty: {
    h1: 'Twelve Yards: penalty shootout vs AI',
    intro: 'A penalty shootout of five kicks each, then sudden death if it is level. You choose where to shoot or which way to dive at the same moment as your opponent, so nobody sees the other pick first. Habits get read, so mix it up.',
    levels: 'Pip has a favourite corner and mostly sticks to it, so you can learn it within a few kicks. Marlow dives where you last shot and shoots away from where you dive. Vesper reads your last few kicks and leans towards swapping corners, loosely enough that you cannot name its next kick. Sable watches for your habits during the match and keeps its own kicks unpredictable; a player who truly mixes can hold it to about even.',
    strategy: [
      'Both of you choose at the same moment, so nobody sees the other pick first. A side that always picks the same corner gets read, so mix it up and watch what your opponent keeps doing.',
      'Top corners are hard to reach, and down the middle only scores if the keeper dives. A match is five kicks each, and if it is level it goes to sudden death, one kick each, until someone is ahead.',
    ],
  },
  puck: {
    h1: 'Glasscut: air hockey vs AI',
    intro: 'A fast table game of air hockey against an AI opponent. Slide your mallet, hit the puck into the other end, and be first to seven goals. It works with a mouse or a finger and needs no account.',
    levels: 'Pip is hand-written rather than trained: it chases the puck and hits it back. Marlow is a trained agent with its own network and slower hands, so it reacts a little later and less sharply than Vesper. Vesper is a trained agent that plays behind a human reaction delay and a capped mallet. Sable is a trained agent with the fastest mallet and the shortest reaction delay in the cast.',
    strategy: [
      'Hit the puck off the side wall to change the angle. A straight shot is easy to see coming. First to 7 goals wins, or the lead when six minutes are up, and a level score goes to a sudden-death goal.',
      'A puck that sits in one half of the table for seven seconds goes to the other side, so nobody can stall. On a phone, put a finger anywhere on the table and drag: the mallet moves the way your finger moves.',
    ],
  },
}

/** Everything the game page says about a game. Loaded with the page, not with the site's first script. */
export function gameSeo(id: GameId): GameSeo {
  return { ...GAME_HEAD[id], ...GAME_TEXT[id] }
}
