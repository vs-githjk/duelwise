import type { GameId, Level } from '@duelwise/core/src/product'

type Levels = Partial<Record<Level, { version?: string }>>

// Only the two fields this file reads are taken from each registry file (named JSON exports), so the rest of the registries, which are large,
// stay out of the entry chunk that every page loads. The try/catch is for plain Bun unit tests, where import.meta.glob does not exist.
let CHAMPIONS: Record<string, unknown> = {}
let LEVELS: Record<string, unknown> = {}
try {
  CHAMPIONS = import.meta.glob(['../../../../packages/agents/registry/*.json', '!../../../../packages/agents/registry/adapters.json'], { eager: true, import: 'champion' }) as Record<string, unknown>
  LEVELS = import.meta.glob(['../../../../packages/agents/registry/*.json', '!../../../../packages/agents/registry/adapters.json'], { eager: true, import: 'levels' }) as Record<string, unknown>
} catch {
  CHAMPIONS = {}
  LEVELS = {}
}

const pick = (files: Record<string, unknown>, game: GameId) => Object.entries(files).find(([path]) => path.endsWith(`/${game}.json`))?.[1]

/**
 * The agent version this build serves for a game and level, named the way the server names it (server/matches.ts agentVersionFor):
 * the level's version, else the champion, else "v1". An offline ticket is only used when it was issued for this version.
 */
export function bundleAgentVersion(game: GameId, level: Level): string {
  const levels = pick(LEVELS, game) as Levels | undefined
  return levels?.[level]?.version ?? (pick(CHAMPIONS, game) as string | undefined) ?? 'v1'
}
