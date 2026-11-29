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
const WHY_SHARED = 'Duelwise is free and needs no account: pick a game and play. The four opponents are the same four characters in every game, so Pip, Marlow, Vesper and Sable give you a ladder of difficulty you can learn. Each opponent\'s strength is measured and shown on its AI page, and a level that has not passed the strength test is labelled Practice instead of being sold as hard.'

const WHY_GAME: Record<GameId, string> = {
  chess: 'In chess, Pip, Marlow and Vesper pick moves like Lichess players of three different rating bands, so each step up feels like a different kind of player.',
  four: 'In Four in a Row the levels run from a small search of six simulations a move up to a search of up to 800 for Sable.',
  holdem: "Hold'em here is played for play chips only, never real money.",
  word: 'In Word Duel you and the AI race to solve the same hidden word, so every guess is also a race.',
  fighter: 'Tinderbox is a best of three that plays on a phone held sideways with touch controls, or on a desktop with a keyboard.',
  arena: 'Coldstore is one on one, and a match ends at seven round wins or after 13 rounds.',
  fleet: 'In a counted Stormglass match the server keeps the enemy fleet, so nobody can see it early.',
  slack: 'Crosscurrent has four different kinds of opponent, from a flip counter with a corner bonus to a search six moves deep.',
  penalty: 'Twelve Yards is a mind game: both sides choose at the same moment, so it rewards mixing up your choices.',
  puck: 'Glasscut opponents differ in reaction delay and mallet speed, from about 300 ms for Pip to about 150 ms for Sable.',
}

/** The shared claims plus one true sentence about this game, so no two pages carry the same block. */
export const whyPlay = (id: GameId): string => `${WHY_SHARED} ${WHY_GAME[id]}`

const GAME_TEXT: Record<GameId, { h1: string; intro: string; levels: string; strategy: string[] }> = {
  chess: {
    h1: 'Chess vs AI: play four levels of opponent',
    intro: 'Chess against four AI opponents, each one tuned to play like players of a different strength. Start with Pip and work up to Sable. A match runs in your browser, and you do not need an account to play.',
    levels: "Pip plays like players in a low Lichess rating band and skips very unlikely moves, so its slips are the ordinary kind; it plays a checkmate in one when it has it. Marlow plays like a middle band player and also screens its candidate moves with a short material check, which rejects most moves that score two pawns or more below the best. Vesper follows a higher band's most likely moves under a stricter screen (one pawn),  and when its own evaluation says it is clearly ahead it avoids repeating a position if another move exists. Sable searches with a learned position evaluator on a fixed node budget, so its move depends on the position and not on how fast your device is.",
    strategy: [
      'Before every move, ask what the last move attacks and what it threatens against your king. Marlow and Vesper screen out most moves that drop material in a short look ahead, so aim for gains that need a longer plan than that look ahead covers.',
      'Aim for a lasting advantage instead: a safer king, a more active piece, a passed pawn. Each match gives you White or Black at random, so be ready to defend as well as attack.',
    ],
  },
  four: {
    h1: 'Four in a Row vs AI: drop discs, line up four',
    intro: 'Take turns dropping discs into a seven column grid and line up four of yours across, up and down or diagonally. Four AI opponents wait, each stronger than the last. It is free and runs in your browser.',
    levels: "Pip searches only a little, with six simulations a move, and picks with a touch of randomness. Marlow plays its network's judgement directly with some randomness, but always takes an immediate win and blocks an open one-move threat. Vesper adds a real search of 120 simulations a move. Sable searches the most, up to 800 simulations within about a second and a half a move, and uses a solver later in the game.",
    strategy: [
      'Look at the cell above each column before you drop: a disc that lets them play on top of it can hand them a win. Your disc falls to the lowest open space, so each column trades height against threats.',
      'Try to build two threats at once. Marlow blocks an open one-move threat, and one disc cannot block two. Each match decides at random whether you drop first or second, and a full board with no line is a draw.',
    ],
  },
  holdem: {
    h1: "Heads-Up Hold'em: poker vs computer",
    intro: "One on one Texas hold'em against an AI opponent, played for play chips only. Choose a short or longer match, and bluff, call or fold your way past Pip, Marlow, Vesper and Sable. Nothing here involves real money.",
    levels: 'Pip calls often and raises cautiously, so it rarely folds and rarely bets big. Marlow also calls often, but before the flop it avoids going all in with its weakest quarter of starting hands. Vesper mixes its bets and protects strong starting hands. Sable also mixes its choices and protects strong starting hands, so its bets give you less to go on.',
    strategy: [
      'Every hand starts with 100 chips each. In a counted match, a player who loses all 100 in one hand loses the match at once, so size your bets knowing that one big mistake can finish it. In a practice match a busted player buys back in for free.',
      'You can fold when the cost of staying in is too high. Choose 5, 10, 15 or 30 hands before you start; a shorter match leaves less time to recover from one bad hand.',
    ],
  },
  word: {
    h1: 'Word Duel: word guess game vs AI',
    intro: 'You and an AI opponent race to solve the same hidden five-letter word, with six guesses each. During the match you see the markers on its guesses but not its letters; they are shown when it ends. Four opponents wait, from careless Pip to sharp Sable.',
    levels: 'Pip guesses any word that fits what it knows, and about 45 times in 100 guesses it forgets one earlier row of markers, so it sometimes plays a word that breaks a clue. Marlow guesses the most common word that fits every clue, and opens with one of the six most common answers. Vesper picks the guess from the remaining candidates that splits them best, opening with one of the starters within a tenth of a bit of the best split. Sable looks one further guess ahead and searches the base word list, not only the words that could still be the answer.',
    strategy: [
      'Use the markers carefully: a green dot is the right letter in the right spot, a yellow ring means the letter is in the word elsewhere, and a grey dash means no remaining match. Repeated letters are counted, so a second copy of a letter can be grey even when the first is green.',
      "During the match you see your opponent's markers but not their letters, which tells you how close they are. If you both solve in the same round, or neither solves, it is a draw.",
    ],
  },
  fighter: {
    h1: 'Tinderbox: 1v1 fighting game vs AI',
    intro: 'A two dimensional fighting game where you win a best of three against an AI fighter. Move, jump, crouch, strike and throw, and learn when each opponent leaves a gap. It runs in your browser on a phone or a desktop: touch controls on a phone, keyboard on desktop.',
    levels: "Easy (Pip) waits 18 frames, about 300 ms, before reacting and is limited to 75 presses a minute. Medium (Marlow) has the same reaction delay but is allowed 95 presses a minute. Hard (Vesper) reacts in 12 frames, about 200 ms, and may use 240 presses a minute. Sable reacts at the site's minimum delay of 3 frames, about 50 ms, with no cap on presses a minute. The first three share one trained network, so what you feel is the difference in speed, not a different plan.",
    strategy: [
      'A round ends when health runs out or time does, and at time out the player with more health wins the round, so a small lead can be defended. The player with more round wins takes the match.',
      'On a phone, hold the device sideways: the left stick moves, jumps and crouches, and the buttons on the right attack.',
    ],
  },
  arena: {
    h1: 'Coldstore: 1v1 shooter vs AI bots',
    intro: 'A first-person shooter played one on one against an AI bot. Buy equipment at the start of each round, use cover, and win more rounds than your opponent. It runs in your browser on a phone, turned sideways with touch controls, or on desktop with keyboard and mouse.',
    levels: "Easy (Pip) reacts after 24 frames, about 400 ms, is limited to 50 presses a minute, and aims with the widest wobble and the slowest turn. Medium (Marlow) has the same reaction delay, but is allowed 70 presses a minute, a quicker turn and less aim wobble; Easy and Medium use the same network. Hard (Vesper) reacts in 12 frames, about 200 ms, with 240 presses a minute allowed and much steadier aim. Sable reacts at the site's minimum delay of 3 frames, about 50 ms, with no cap on presses a minute or turn speed and no aim wobble.",
    strategy: [
      'Buy your equipment at the start of each round, and use cover to stay alive while you reload. The match ends at seven round wins or after 13 rounds, and at time out the player with more health wins the round.',
      'Move between cover rather than across open ground. On a phone, turn the device sideways: the left stick moves, you drag the right side to aim, and you hold Fire to shoot.',
    ],
  },
  fleet: {
    h1: 'Stormglass: sea battle game vs AI',
    intro: 'Place five ships on a grid, then take turns firing at the other fleet until one side is sunk. The opponent cannot see your ships and you cannot see theirs. Four AI opponents wait, each with its own way of hunting.',
    levels: 'Pip hunts on a checkerboard pattern and follows up an open hit about six times in ten. Marlow hunts where its probability map says ships fit best, but follows up a hit only about half the time. Vesper hunts the same way and works around every open hit. Sable uses its probability map to choose every shot, whether it is hunting or finishing a ship.',
    strategy: [
      'Place five ships of length 5, 4, 3, 3 and 2, and spread them out. The smallest ship hides in the gaps you have not checked, so when it is the last one left, search the squares between your earlier misses.',
      'A flame means a hit and a grey dot a miss. The fleet tally shows which enemy ships are still afloat, so use it to decide which size of ship you are hunting. In a counted match the server keeps the enemy fleet, so nobody can see it early.',
    ],
  },
  slack: {
    h1: 'Crosscurrent: reversi style game vs AI',
    intro: 'A reversi style board game: place a disc so that a line of your opponent’s discs ends in one of yours, and every disc in the line flips. Corners are gold and edges are hard to flip. Four AI opponents wait.',
    levels: 'Pip counts the discs each move would flip, adds a bonus for corners, and plays a random legal move about 1 time in 5, so it usually favours big flips and corners. Marlow searches three moves ahead. Vesper searches four moves ahead and also weighs how many moves each side will have, which is how it limits your options. Sable searches six moves ahead with the same weighing and solves the ending exactly once eight or fewer cells are empty.',
    strategy: [
      'Corners can never be flipped and edges are hard to flip, so aim for them. A player with no legal move must pass, and the game ends when neither side can move, usually when the board is full.',
      'A ring marks each cell where you may place, and small dots show the discs that would flip. Look at what your move opens up for the other side before you play. Each match gives you the dark or the pale discs at random.',
    ],
  },
  penalty: {
    h1: 'Twelve Yards: penalty shootout vs AI',
    intro: 'A penalty shootout of five kicks each, then sudden death if it is level. You choose where to shoot or which way to dive at the same moment as your opponent, so nobody sees the other pick first. Habits get read, so mix it up.',
    levels: 'Pip has a favourite corner and its mirror, blended with a wider mix, so a habit shows but other zones turn up too. Marlow favours shooting away from the side you dived to most, and as keeper favours covering your last shot, mixing in other choices. Vesper reads your last few kicks and leans towards swapping corners, loosely enough that its next kick is hard to name. Sable gives more weight to what it has seen you do, up to a cap, and keeps the rest of its choice mixed, so a player who truly mixes can hold it to about even.',
    strategy: [
      'Both of you choose at the same moment, so nobody sees the other pick first. A side that always picks the same corner gets read, so mix it up and watch what your opponent keeps doing.',
      'Top corners are hard to reach. A shot down the middle usually scores past a keeper who dives, but has only about a 3 in 100 chance if the keeper stays. A match is five kicks each; if it is level it goes to sudden death for up to 12 extra rounds each, and then it is a draw.',
    ],
  },
  puck: {
    h1: 'Glasscut: air hockey vs AI',
    intro: 'A fast table game of air hockey against an AI opponent. Slide your mallet, hit the puck into the other end, and be first to seven goals. It works with a mouse or a finger and needs no account.',
    levels: 'Pip is hand-written rather than trained: it chases the puck and hits it back, with a reaction delay of about 300 ms. The other three are trained agents. Marlow reacts after about 250 ms, Vesper after about 200 ms, and Sable after about 150 ms, the shortest of the four Glasscut opponents. Their mallets get faster and their aim steadier with each level, with Sable the fastest.',
    strategy: [
      'Hit the puck off the side wall to change the angle. A straight shot is easy to see coming. First to 7 goals wins, or the lead when six minutes are up, and a level score goes to a sudden-death goal; a match that is still level after 10 minutes in total is a draw.',
      'A puck that sits in one half of the table for seven seconds goes to the other side, so nobody can stall. On a phone, put a finger anywhere on the table and drag: the mallet moves the way your finger moves.',
    ],
  },
}

/** Everything the game page says about a game. Loaded with the page, not with the site's first script. */
export function gameSeo(id: GameId): GameSeo {
  return { ...GAME_HEAD[id], ...GAME_TEXT[id] }
}
