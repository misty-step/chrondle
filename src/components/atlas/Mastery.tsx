import { centuryName, mastery, median, type Book } from "@/lib/atlas";

function Score({ n, label }: { n: number | null; label: string }) {
  return (
    <div>
      <strong>{n ?? "—"}</strong>
      <span>{label}</span>
    </div>
  );
}
export function Mastery({ book, read }: { book: Book; read: (key: string) => void }) {
  const m = mastery(book);
  const recent = m.classic.slice(-20);
  const last = median(recent.slice(-5).map((c) => c.miss));
  const before = median(recent.slice(-10, -5).map((c) => c.miss));
  return (
    <div className="mastery">
      <div className="atlas-subhead">
        <h2>Your record</h2>
        <span className="imprint">
          {book.editions.length} {book.editions.length === 1 ? "puzzle" : "puzzles"}
        </span>
      </div>
      <section className="ledger">
        <div>
          <h3>Classic</h3>
          <div>
            <Score n={m.best} label="Fewest guesses" />
            <Score n={m.guesses} label="Median guesses" />
            <Score n={m.miss} label="Median years off on first guess" />
          </div>
        </div>
        <div>
          <h3>Order</h3>
          <div>
            <Score n={m.order.length ? Math.max(...m.order) : null} label="Best out of five" />
            <Score n={median(m.order)} label="Median correct" />
            <Score n={m.perfect} label="Perfect timelines" />
          </div>
        </div>
      </section>
      {m.pairs > 0 && (
        <p className="pair-line">
          ✦ {m.pairs} Perfect {m.pairs === 1 ? "Pair" : "Pairs"} · Bullseye or Historian and a
          perfect Order on the same day.
        </p>
      )}
      <section className="intuition">
        <div>
          <h3>First instincts</h3>
          <p>
            {before !== null && last !== null && recent.length >= 10
              ? "Your first guesses were " +
                last +
                " years off in the last five editions, compared with " +
                before +
                " in the five before that (median)."
              : "How close your first guess came to the year. Select a puzzle number to revisit its stories."}
          </p>
        </div>
        {recent.length ? (
          <ol>
            {[...recent].reverse().map((row) => {
              const max = Math.max(...recent.map((c) => c.miss), 1);
              return (
                <li key={row.number}>
                  <button
                    type="button"
                    aria-label={"Read Classic #" + row.number}
                    onClick={() => read(row.key)}
                  >
                    #{row.number}
                  </button>
                  <div>
                    <i style={{ width: (row.miss / max) * 100 + "%" }} />
                  </div>
                  <span>
                    {row.miss ? row.miss + (row.miss === 1 ? " year" : " years") : "Exact"}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p>Finish a Classic to see your first guess here.</p>
        )}
      </section>
      {m.strengths.length > 0 && (
        <section className="intuition">
          <div>
            <h3>Familiar ground</h3>
            <p>
              Centuries where you’ve played at least three Classics, ranked by median first-guess
              distance.
            </p>
          </div>
          <div>
            {m.strengths.map((s) => (
              <p key={s.period}>
                {centuryName(s.period)} · {s.offset} years off · {s.count} games
              </p>
            ))}
          </div>
        </section>
      )}
      <details>
        <summary>How the marks are earned</summary>
        <dl>
          {[
            ["Bullseye", "Name the year on your first guess."],
            ["Historian", "Solve Classic in two or three guesses using only the first clue."],
            ["Close Call", "Start within five years of the answer when no higher mark applies."],
            ["Perfect Order", "Place all five stories correctly."],
            [
              "Perfect Pair",
              "Earn Perfect Order and Bullseye or Historian on the same daily edition.",
            ],
          ].map(([a, b]) => (
            <div key={a}>
              <dt>{a}</dt>
              <dd>{b}</dd>
            </div>
          ))}
        </dl>
        <p>Older games without a saved guess trail or placements are kept out of the statistics.</p>
      </details>
    </div>
  );
}
