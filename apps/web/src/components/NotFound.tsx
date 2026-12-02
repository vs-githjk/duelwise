import { Link } from '@tanstack/react-router'

export function NotFound() {
  return (
    <section className="club-panel my-10 grid max-w-md justify-items-start gap-3" data-testid="not-found">
      <h1 className="club-h2">Page not found</h1>
      <p className="text-muted">That address does not lead anywhere on this site.</p>
      <Link to="/play" className="club-step">
        Browse the games
      </Link>
    </section>
  )
}
