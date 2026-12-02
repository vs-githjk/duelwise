import type { GameId, Level } from '@duelwise/core/src/product'
import { registryFor } from '../lib/registries'
import { LEVELS_ORDER } from './data'

/** The levels of a game that have a measured strength: the ones with a medal to win. */
export function publishedLevels(game: GameId): Set<Level> {
  const reg = registryFor(game)
  return new Set(LEVELS_ORDER.filter((l) => reg?.levels[l] && reg.measured[l]))
}
