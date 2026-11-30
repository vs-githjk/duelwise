import { useEffect } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import type { GameId } from '@duelwise/core'
import { chooseSlowPractice, clearSlowStart, slowPracticeCopy, useSlowStart } from '../lib/slow-start'

const root = getRouteApi('__root__')

/**
 * Shown by every game page (through GameShell) while a rated start is slow: a status line and one button that plays Practice instead.
 * After the tap it keeps the line that says what happens if the rated start was already received.
 */
export function SlowStart({ game }: { game: GameId }) {
  const slow = useSlowStart()
  // The same sign-in state UserMenu reads: a guest's rated row moves no rating, so the guest copy has no loss line.
  const signedIn = Boolean(root.useLoaderData()?.user)
  // Leaving the page drops the offer, so the next game page never opens with an old one.
  useEffect(() => () => clearSlowStart(), [])
  // An offer belongs to one game: the next page's first render never shows the previous game's box.
  if (slow.phase === 'none' || slow.game !== game) return null
  return (
    <div role="status" className="grid gap-2 rounded-card border border-line bg-surface p-3 text-sm" data-testid="slow-start">
      {slow.phase === 'offer' ? (
        <>
          <p className="font-semibold text-ink" data-testid="slow-start-status">Connecting</p>
          <p className="text-muted">The rated start is taking a while. You can keep waiting, or play Practice now.</p>
          <button type="button" onClick={chooseSlowPractice} data-testid="slow-start-practice" className="min-h-11 justify-self-start rounded-control border border-line bg-surface-2 px-4 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
            Play Practice instead
          </button>
        </>
      ) : (
        <p className="text-muted" data-testid="slow-start-notice">{slowPracticeCopy(slow.game, signedIn)}</p>
      )}
    </div>
  )
}
