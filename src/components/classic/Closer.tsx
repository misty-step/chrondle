"use client";

import { illustration } from "@/lib/storyArt";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { dateOf, loadTrail, validYear, type Trail } from "@/lib/closer";
import { saveDraft } from "@/lib/edition";
import { GAME_CONFIG } from "@/lib/constants";
import { playSound } from "@/lib/sound/soundEngine";
import { EraToggle } from "@/components/kit/EraToggle";
import { reportClassicSubmissionError } from "@/lib/classicSubmissionReporting";
import "./closer.css";

interface Props {
  answer: number;
  events: string[];
  draftId?: string;
  number?: number;
  archive?: boolean;
  complete?: boolean;
  onSolve?: (count: number) => Promise<boolean>;
  onNext?: () => void;
  plate?: (index: number) => ReactNode;
  children?: ReactNode;
}

function Print({ story }: { story: string }) {
  return (
    <span
      aria-hidden="true"
      className="year-art"
      style={{ backgroundImage: "url(" + illustration(story) + ")" }}
    />
  );
}

function Share({ count, number, archive }: Pick<Props, "archive" | "number"> & { count: string }) {
  const [message, setMessage] = useState("");
  const path = archive && number ? "/archive/puzzle/" + number : "/classic";
  const copy =
    "Chrondle Classic" +
    (number ? " #" + number : "") +
    " · " +
    count +
    "\nhttps://www.chrondle.app" +
    path;
  return (
    <>
      <button
        className="plain-action"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(copy);
            playSound("press");
            setMessage("Result copied");
          } catch {
            setMessage(copy);
          }
        }}
      >
        Copy result
      </button>
      <span className="share-response" role="status">
        {message}
      </span>
    </>
  );
}

export function Closer({
  answer,
  events,
  draftId,
  number,
  archive,
  complete,
  onSolve,
  onNext,
  plate,
  children,
}: Props) {
  const key = draftId && draftId + ".closer";
  const [trail, setTrail] = useState(() => loadTrail(key, events.length, answer));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  const verdict = useRef<HTMLDivElement>(null);
  const { text, era, misses, clue } = trail;
  const solved = (onNext || complete) && trail.solved === answer;
  const guess = Number(text) * (era === "BC" ? -1 : 1);
  const count = misses.length + 1;
  const score = count + (count === 1 ? " guess" : " guesses");
  const last = misses.at(-1);
  const direction = (year: number) => (year < answer ? "Later" : "Earlier");
  const warning = !text
    ? ""
    : !validYear(guess)
      ? "Enter 1 to " +
        (era === "BC" ? -GAME_CONFIG.MIN_YEAR : GAME_CONFIG.MAX_YEAR) +
        " " +
        era +
        "."
      : misses.some((item) => item.year === guess)
        ? "Already tried " + dateOf(guess) + "."
        : "";
  const rows = solved ? [...misses, { year: answer, clue }] : misses;

  function update(changes: Partial<Trail>) {
    const next = { ...trail, solved: undefined, ...changes };
    setTrail(next);
    setError("");
    saveDraft(key, next);
  }
  useEffect(() => {
    if (solved && lock.current) {
      verdict.current?.focus();
      playSound("success");
    }
  }, [solved]);

  async function submit() {
    if (lock.current || !text || warning || solved) return;
    if (guess !== answer) {
      update({ text: "", misses: [...misses, { year: guess, clue }] });
      playSound("tick", { variant: guess < answer ? "high" : "low" });
      field.current?.focus({ preventScroll: true });
      return;
    }
    lock.current = true;
    setSaving(true);
    let accepted = false;
    try {
      accepted = onSolve ? await onSolve(count) : true;
    } catch {
      reportClassicSubmissionError("save");
    }
    if (accepted) {
      update({ text: "", solved: answer });
    } else {
      lock.current = false;
      setError("Couldn’t save your guess. Try again.");
    }
    setSaving(false);
  }

  function turn(index: number) {
    if (solved) setTrail({ ...trail, clue: index });
    else update({ clue: index });
    playSound("deal");
  }

  return (
    <section aria-label={onNext ? "Closer" : "Classic"} className="year-game">
      <div className="story-page">
        <div className="story-art" key={clue}>
          {plate?.(clue) ?? <Print story={events[clue]} />}
        </div>
        <div className="clue-tools">
          <span className="imprint">
            Clue {clue + 1} of {events.length}
          </span>
          {events.length > 1 && (
            <div>
              {clue > 0 && (
                <button type="button" disabled={saving} onClick={() => turn(clue - 1)}>
                  Previous
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => turn((clue + 1) % events.length)}
              >
                {clue === events.length - 1 ? "First clue" : "Next clue"}
              </button>
            </div>
          )}
        </div>
        <p className="year-story" aria-live="polite">
          <span key={clue}>{events[clue]}</span>
        </p>
      </div>
      <div className="year-desk">
        {solved ? (
          <div className="year-win" ref={verdict} tabIndex={-1} data-testid="results-focus-anchor">
            <p className="imprint">Exactly right</p>
            <h2 translate="no">{dateOf(answer)}</h2>
            <strong>{score}</strong>
            {onNext ? (
              <button className="plain-action" type="button" onClick={onNext}>
                Another year
              </button>
            ) : (
              <Share count={score} number={number} archive={archive} />
            )}
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <h2>
              What <em>year</em> was it?
            </h2>
            <div className="year-instruction" role="status" aria-atomic="true">
              {last ? (
                <span key={last.year}>
                  <strong>{direction(last.year)}</strong> than{" "}
                  <b translate="no">{dateOf(last.year)}</b>
                </span>
              ) : (
                <span>Find the exact year. Unlimited guesses.</span>
              )}
            </div>
            <div className="guess-line">
              <input
                ref={field}
                aria-label="Year"
                type="text"
                placeholder="Year"
                inputMode="numeric"
                autoComplete="off"
                enterKeyHint="send"
                disabled={saving}
                aria-invalid={!!warning}
                value={text}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (/^\d{0,4}$/.test(raw)) update({ text: raw });
                }}
              />
              <EraToggle
                showLabels
                value={era}
                onChange={(value) => update({ era: value })}
                disabled={saving}
              />
              <button type="submit" className="guess" disabled={saving || !text || !!warning}>
                {saving ? "Saving…" : "Guess"}
              </button>
            </div>
            {(error || warning) && (
              <p className="year-error" role="alert">
                {error || warning}
              </p>
            )}
          </form>
        )}
        {rows.length > 0 && (
          <div className="year-trail">
            <div className="imprint">Your guesses · {rows.length}</div>
            <ol aria-label="Your guesses">
              {rows
                .slice()
                .reverse()
                .map(({ year, clue: index }, i) => (
                  <li key={year}>
                    <small>{rows.length - i}</small>
                    {plate?.(index) ?? <Print story={events[index]} />}
                    <b translate="no">{dateOf(year)}</b>
                    <span>{year === answer ? "Correct" : direction(year)}</span>
                  </li>
                ))}
            </ol>
          </div>
        )}
      </div>
      {solved && children && <div className="year-after">{children}</div>}
    </section>
  );
}
