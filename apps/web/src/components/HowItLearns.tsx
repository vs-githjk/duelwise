
const STEPS = [
  {
    title: 'You play a full match',
    body: 'Guests play too and are on the wins board. Sign in to get an Elo per game and keep your name on other devices.',
  },
  {
    title: 'The match is replayed and checked',
    body: 'The server replays every move through the same deterministic game core. Abandoned, invalid, too short or inhumanly fast matches never reach training.',
  },
  {
    title: 'A challenger has to earn promotion',
    body: 'In games that learn from people, checked human matches help train a challenger. It ships only after it beats the current champion in a gated head-to-head, and each game’s stats page shows which games learn from humans today.',
  },
]

/** How the AI learns, as a notice board: three pinned cards for the steps and a fourth, pinned beside them, for the latest version note. */
/** `closing` is built on the server from the registries (which games train on matches), so the landing does not ship the registry files. */
export function HowItLearns({ latest, closing }: { latest?: { headline: string; body: string }; closing: string }) {
  return (
    <section className="club-sec" data-testid="how-it-learns" aria-labelledby="how-learns-h">
      <h2 id="how-learns-h" className="club-h2">
        How the AI learns
      </h2>
      <div className="club-pinboard">
        <div className="club-pinin">
          <ol>
            {STEPS.map((s, i) => (
              <li key={s.title} className="club-card">
                <small>Step {i + 1}</small>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
          {latest && latest.headline ? (
            <aside className="club-card note" data-testid="strip-learning" aria-label="Latest">
              <small>Latest</small>
              <h3>{latest.headline}</h3>
              <p>{latest.body}</p>
            </aside>
          ) : null}
        </div>
      </div>
      <p className="club-fineprint">
        {closing}
      </p>
    </section>
  )
}
