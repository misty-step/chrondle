"use client";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { ThemeToggle } from "@/components/kit/ThemeToggle";
import { SoundToggle } from "@/components/kit/SoundToggle";
import { Wordmark } from "@/components/Wordmark";
import { playSound } from "@/lib/sound/soundEngine";
import { cards, dateLabel, editions, thread, anchor, type Card } from "./cards";

const names = ["One bet", "Closer", "Time Walk"];
const ids = ["bet", "closer", "walk"];
function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
export function Studies() {
  const index = useSyncExternalStore(
    subscribe,
    () => Math.max(0, ids.indexOf(location.hash.slice(1))),
    () => 0,
  );
  return (
    <>
      <header className="mastbar">
        <Link href="/?all=1" className="wordmark" aria-label="Chrondle">
          <Wordmark />
        </Link>
        <div className="tools">
          <SoundToggle />
          <ThemeToggle />
        </div>
      </header>
      <main className="studies">
        <h1 className="imprint">Play studies · Practice only</h1>
        <nav aria-label="Compare games">
          {names.map((name, i) => (
            <a
              key={name}
              href={"#" + ids[i]}
              aria-current={index === i ? "page" : undefined}
              onClick={() => playSound("whoosh")}
            >
              {name}
            </a>
          ))}
        </nav>
        <div hidden={index !== 0}>
          <YearGame bet />
        </div>
        <div hidden={index !== 1}>
          <YearGame bet={false} />
        </div>
        <div hidden={index !== 2}>
          <TimeWalk />
        </div>
        <p className="study-note">
          Switch games to compare them. Your place holds while this page is open. Daily scores and
          streaks stay separate.
        </p>
      </main>
    </>
  );
}
function Plate({ card }: { card: Card }) {
  const position =
    card.plate === 12
      ? "52% 99.55%"
      : (card.plate % 3) * 49.7 + 0.3 + "% " + (Math.floor(card.plate / 3) * 33 + 0.5) + "%";
  return (
    <span
      className={"plate" + (card.plate === 12 ? " arena" : "")}
      style={{ backgroundPosition: position }}
      aria-hidden="true"
    />
  );
}
function Print({ card }: { card: Card }) {
  return (
    <div className="study-print">
      <Plate card={card} />
      <div>
        <strong>
          {card.title} · {dateLabel(card)}
        </strong>
        <p>{card.fact}</p>
        <a href={card.url} target="_blank" rel="noreferrer">
          {card.source} ↗
        </a>
      </div>
    </div>
  );
}
const bets = [0, 5, 25, 50, 100];
function YearGame({ bet }: { bet: boolean }) {
  const [edition, setEdition] = useState(bet ? 0 : 1);
  const [revealed, reveal] = useState(0);
  const [input, setInput] = useState("");
  const [radius, setRadius] = useState(0);
  const [tried, setTried] = useState<number[]>([]);
  const field = useRef<HTMLInputElement>(null);
  const { plates, clues } = editions[edition];
  const answer = cards[plates[0]].year;
  const year = Number(input);
  const attempt = tried.at(-1);
  const within = bet ? radius : 5;
  const hit = attempt !== undefined && Math.abs(attempt - answer) <= within;
  const finished = hit || tried.length === (bet ? 1 : 4);
  const value = [100, 80, 60][revealed];
  const points = Math.round(value * [1, 0.85, 0.6, 0.4, 0.2][bets.indexOf(radius)]);
  const low = Math.max(1, ...tried.filter((n) => n < answer).map((n) => n + 6));
  const high = Math.min(2026, ...tried.filter((n) => n > answer).map((n) => n - 6));
  const valid = year >= low && year <= high && Number.isInteger(year);
  const title = bet ? "One bet for the year" : "How close can you get?";
  const message = attempt === undefined ? "" : attempt < answer ? "Later" : "Earlier";
  function next() {
    setEdition((edition + 1) % editions.length);
    reveal(0);
    setInput("");
    setRadius(0);
    setTried([]);
    playSound("deal");
  }
  const wager = radius
    ? Math.max(year - radius, 1) + " – " + Math.min(year + radius, 2026)
    : String(year);
  return (
    <section className={"study-year " + (bet ? "bet" : "closer")} aria-label={names[bet ? 0 : 1]}>
      {finished ? (
        <div className="study-end">
          <div role="status">
            <p className="imprint">
              {hit
                ? bet
                  ? points + " points"
                  : attempt === answer
                    ? "Exactly right"
                    : "Within five years"
                : bet
                  ? "Outside your bet"
                  : "Four guesses"}
            </p>
            <h2>{answer}</h2>
            <p>{bet ? "You backed " + wager + "." : "You guessed " + tried.join(" → ") + "."}</p>
          </div>
          <button className="seal" onClick={next}>
            Another year →
          </button>
          {plates.map((i) => (
            <Print card={cards[i]} key={i} />
          ))}
        </div>
      ) : (
        <>
          <h2>{title}</h2>
          <p className="study-help">
            {bet
              ? "Choose a year. Cover more time for fewer points."
              : "Get within five years in four tries. Choose inside the narrowing range."}
          </p>
          <div className="study-paper">
            <div className="study-row imprint">
              <span>
                {bet ? "Clue " + (revealed + 1) + " of 3" : "Guess " + (tried.length + 1) + " of 4"}
              </span>
              <span>{bet ? value + " pts left" : low + " – " + high + " AD"}</span>
            </div>
            <div aria-live="polite">
              <p className="study-clue" key={revealed}>
                {clues[revealed]}
              </p>
              {bet && revealed < 2 && (
                <button
                  type="button"
                  className="more"
                  onClick={() => {
                    reveal(revealed + 1);
                    playSound("deal");
                  }}
                >
                  Another clue <small>−20 pts</small>
                </button>
              )}
              {revealed > 0 && (
                <details>
                  <summary>Earlier clues</summary>
                  {clues.slice(0, revealed).map((s) => (
                    <p key={s}>{s}</p>
                  ))}
                </details>
              )}
              {!bet && tried.length > 0 && (
                <div className="tries">
                  {tried.map((n) => (
                    <span key={n}>
                      {n} {n < answer ? "↑" : "↓"}
                    </span>
                  ))}
                  <strong>
                    {message} than {attempt}
                  </strong>
                </div>
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!valid || finished) return;
                const won = Math.abs(year - answer) <= within;
                playSound(won ? "success" : bet || tried.length === 3 ? "miss" : "tick");
                setTried([...tried, year]);
                if (!bet && !won && tried.length < 3) {
                  reveal(Math.min(2, revealed + 1));
                  setInput("");
                  field.current?.focus();
                }
              }}
            >
              <label>
                Year{" "}
                <input
                  ref={field}
                  aria-label="Year"
                  value={input}
                  placeholder="— — — —"
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="off"
                  onChange={(e) => setInput(e.target.value.replace(/[^0-9]/g, ""))}
                />{" "}
                AD
              </label>
              {bet && (
                <div className="wagers" role="group" aria-label="Years either side">
                  {bets.map((n) => (
                    <button
                      type="button"
                      key={n}
                      onClick={() => {
                        setRadius(n);
                        playSound("tick");
                      }}
                      aria-pressed={n === radius}
                    >
                      {n ? "±" + n : "Exact"}
                    </button>
                  ))}
                </div>
              )}
              <button className="seal" disabled={!valid}>
                {!valid
                  ? "Enter " + low + " – " + high + " AD"
                  : bet
                    ? "Bet on " + wager + " · " + points + " pts"
                    : "Try " + year + " →"}
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  );
}
function TimeWalk() {
  const [marks, mark] = useState<boolean[]>([]);
  const [flipped, flip] = useState(false);
  const [inspecting, inspect] = useState(anchor);
  const detail = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const lives = 3 - marks.filter((m) => !m).length;
  const over = !lives || marks.length === thread.length;
  const card = thread[marks.length - Number(flipped)];
  const dated = [anchor, ...thread.slice(0, marks.length)].sort((a, b) => a.year - b.year);
  const right = marks.at(-1);
  function moveUp() {
    sheet.current?.focus({ preventScroll: true });
    sheet.current?.scrollIntoView({ block: "start" });
  }
  function gap(i: number) {
    if (flipped || over) return null;
    const before = dated[i - 1],
      after = dated[i];
    const label = before
      ? after
        ? dateLabel(before) + " – " + dateLabel(after)
        : "After " + dateLabel(before)
      : "Before " + dateLabel(after);
    return (
      <button
        className="study-gap"
        onClick={() => {
          const correct = dated.filter((other) => other.year < card.year).length === i;
          mark([...marks, correct]);
          flip(true);
          playSound(correct ? "chime" : "miss");
          moveUp();
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <section className="walk" aria-label="Time Walk" ref={sheet} tabIndex={-1}>
      <div className="study-row imprint">
        <span>
          {over ? "Run complete" : "Card " + (marks.length + Number(!flipped)) + " of 10"}
        </span>
        <span aria-label={lives + " lives left"} className="hearts">
          {"♥".repeat(lives)}
          {"♡".repeat(3 - lives)}
        </span>
      </div>
      <div className="walk-deal">
        {flipped ? (
          <div aria-live="polite">
            <p className="imprint">
              {right ? "Correct" : "Miss · One life lost"}
              {over ? " · " + marks.filter(Boolean).length + " / 10 placed" : ""}
            </p>
            <Print card={card} />
            <button
              className="seal"
              onClick={() => {
                if (over) mark([]);
                flip(false);
                playSound("deal");
                moveUp();
              }}
            >
              {over ? "Play again" : "Next card"} →
            </button>
          </div>
        ) : (
          <>
            <h2 key={card.plate} className="study-clue">
              {card.clue}
            </h2>
            <p className="study-help">Pick a gap. Three misses end the run.</p>
          </>
        )}
      </div>
      <div className="thread">
        {dated.map((story, i) => (
          <div key={story.plate}>
            {gap(i)}
            <button
              className={"stamp" + (flipped && story === card ? " new-stamp" : "")}
              aria-haspopup="dialog"
              onClick={() => {
                inspect(story);
                detail.current?.showModal();
                playSound("press");
              }}
            >
              <Plate card={story} />
              <span>
                <b>{dateLabel(story)}</b> {story.title}
              </span>
              <span aria-hidden="true">↗</span>
            </button>
          </div>
        ))}
        {gap(dated.length)}
      </div>
      <dialog
        aria-label="Explore event"
        ref={detail}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div>
          <button
            className="close-print"
            aria-label="Close event"
            onClick={() => detail.current?.close()}
          >
            ×
          </button>
          <Print card={inspecting} />
          <p>{inspecting.clue}</p>
        </div>
      </dialog>
    </section>
  );
}
