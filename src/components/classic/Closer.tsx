"use client";

import { StoryImage } from "@/components/StoryImage";
import { ShareSheet } from "@/components/ShareSheet";
import { DiscoveryNote } from "@/components/atlas/DiscoveryNote";
import { classicCard } from "@/lib/scorecard";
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
  date?: string;
  context?: string;
  complete?: boolean;
  savedTrail?: Trail;
  onSolve?: (count: number) => Promise<boolean>;
  onNext?: () => void;
  plate?: (index: number) => ReactNode;
  children?: ReactNode;
}

export function Closer({
  answer,
  events,
  draftId,
  number,
  archive,
  date,
  context,
  complete,
  savedTrail,
  onSolve,
  onNext,
  plate,
  children,
}: Props) {
  const key = draftId && draftId + ".closer";
  const limit = Math.min(events.length, 6);
  const [review, setReview] = useState(false);
  const [loadedKey, setLoadedKey] = useState(key);
  const [draft, setDraft] = useState(() => loadTrail(key, limit, answer));
  const trail = savedTrail ?? draft;

  if (key && key !== loadedKey) {
    setLoadedKey(key);
    const loaded = loadTrail(key, limit, answer);
    if (loaded.misses.length > 0 || loaded.solved !== undefined || loaded.clue > 0) {
      setDraft(loaded);
    }
  }

  useEffect(() => {
    if (savedTrail) return;
    if (key && (draft.misses.length > 0 || draft.solved !== undefined || draft.clue > 0)) {
      saveDraft(key, draft);
    }
  }, [key, draft, savedTrail]);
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
    setDraft(next);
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

  const visible = solved && review ? limit : clue + 1;
  const bank = (
    <div className="clue-bank">
      {events.slice(0, visible).map((story, i) =>
        i === clue ? null : (
          <article key={i}>
            {plate?.(i) ?? <StoryImage year={answer} story={story} />}
            <div>
              <span className="imprint">
                {i > clue ? "Unused" : "Clue"} {i + 1}
              </span>
              <p>{story}</p>
            </div>
          </article>
        ),
      )}
    </div>
  );

  return (
    <section aria-label={onNext ? "Closer" : "Classic"} className="year-game">
      <div className="story-page">
        <div className="story-art" key={clue}>
          {plate?.(clue) ?? <StoryImage year={answer} className="year-art" story={events[clue]} />}
        </div>
        <div className="clue-tools">
          <span className="imprint">
            {clue + 1} of {limit} {limit === 1 ? "clue" : "clues"} used
          </span>
          {visible < limit && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                playSound("deal");
                if (solved) setReview(true);
                else update({ clue: clue + 1 });
              }}
            >
              {solved ? "Read all clues" : "Next clue"}
            </button>
          )}
        </div>
        <p className="year-story" aria-live="polite">
          <span key={clue}>{events[clue]}</span>
        </p>
        {visible > 1 && bank}
      </div>
      <div className="year-desk">
        {solved ? (
          <div className="year-win" ref={verdict} tabIndex={-1} data-testid="results-focus-anchor">
            <p className="imprint">Exactly right</p>
            <h2 translate="no">{dateOf(answer)}</h2>
            <strong>{score}</strong> · {clue + 1} {clue === 0 ? "clue" : "clues"}
            {onNext ? (
              <button className="plain-action" type="button" onClick={onNext}>
                Another year
              </button>
            ) : !number ? (
              <ShareSheet
                data={classicCard(
                  rows.map((r) => r.clue + 1),
                  number,
                )}
              />
            ) : (
              <DiscoveryNote
                edition={{
                  mode: "Classic",
                  number,
                  date,
                  archive: !!archive,
                  context,
                  stories: events.map((text) => ({ year: answer, text })),
                  classic: { first: rows[0].year, guesses: count, clues: clue + 1 },
                }}
                card={classicCard(
                  rows.map((r) => r.clue + 1),
                  number,
                )}
              />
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
                    <span className="used-count">
                      {index + 1} {index === 0 ? "clue" : "clues"}
                    </span>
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
