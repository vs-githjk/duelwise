/** Shown by the router when a page takes longer than a moment to load: a slim moving bar and a small status line, so a tap never looks dead. */
export function PendingBar() {
  return (
    <div role="status" className="grid justify-items-start gap-3 py-6" data-testid="route-pending">
      <span className="pending-bar" aria-hidden="true" />
      <div className="club-statechalk">
        <b>Setting up the tables...</b>
        <span className="bar" aria-hidden="true" />
      </div>
    </div>
  )
}
