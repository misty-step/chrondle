"use client";

import React, { useId, useRef, useState } from "react";
import { readDraft, saveDraft } from "@/lib/edition";
import { playSound } from "@/lib/sound/soundEngine";
import { Button } from "@/components/ui/button";
import { EraToggle } from "@/components/kit/EraToggle";
import { SCORING_CONSTANTS, computeScoreBreakdown } from "@/lib/scoring";
import { GAME_CONFIG } from "@/lib/constants";
import {
  yearDistance,
  shiftYear,
  convertToInternalYear,
  convertFromInternalYear,
  type Era,
} from "@/lib/eraUtils";
import { formatYearRange, formatYearStandard } from "@/lib/displayFormatting";
import { cn } from "@/lib/utils";
import type { HintCount } from "@/types/range";

interface RangeInputProps {
  onCommit: (payload: {
    start: number;
    end: number;
    hintsUsed: number;
  }) => void | boolean | Promise<void | boolean>;
  draftId?: string;
  minYear?: number;
  maxYear?: number;
  disabled?: boolean;
  className?: string;
  hintsUsed?: number;
  isOneGuessMode?: boolean;
  value?: [number, number];
  onChange?: (range: [number, number]) => void;
}

type YearField = "start" | "end";
interface YearDraft {
  text: string;
  era: Era;
  touched: boolean;
}
interface RangeDraft {
  key: string;
  start: YearDraft;
  end: YearDraft;
}

function createDraft(key: string, value?: [number, number]): RangeDraft {
  const field = (year?: number): YearDraft => {
    const converted = year ? convertFromInternalYear(year) : null;
    return {
      text: converted ? String(converted.year) : "",
      era: converted?.era ?? "AD",
      touched: false,
    };
  };
  return { key, start: field(value?.[0]), end: field(value?.[1]) };
}

function parseYear(draft: YearDraft, minYear: number, maxYear: number): number | null {
  if (!/^\d+$/.test(draft.text.trim())) return null;
  const year = Number(draft.text);
  if (!Number.isSafeInteger(year) || year <= 0) return null;
  const internalYear = convertToInternalYear(year, draft.era);
  return internalYear >= minYear && internalYear <= maxYear ? internalYear : null;
}

export function RangeInput({
  onCommit,
  draftId,
  minYear = GAME_CONFIG.MIN_YEAR,
  maxYear = GAME_CONFIG.MAX_YEAR,
  disabled = false,
  className,
  hintsUsed = 0,
  isOneGuessMode = false,
  value,
  onChange,
}: RangeInputProps) {
  const id = useId();
  const review = useRef<HTMLDialogElement>(null);
  const endRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const controlled = value !== undefined && onChange !== undefined;
  const key = `${minYear}:${maxYear}:${controlled ? value.join(":") : "internal"}`;
  const [storedDraft, setDraft] = useState(() => {
    const saved = readDraft(draftId) as Partial<RangeDraft> | null;
    const validField = (field?: YearDraft) =>
      field && typeof field.text === "string" && ["AD", "BC"].includes(field.era);
    if (!controlled && saved?.key === key && validField(saved.start) && validField(saved.end))
      return saved as RangeDraft;
    return createDraft(key, controlled ? value : undefined);
  });
  const draft =
    storedDraft.key === key ? storedDraft : createDraft(key, controlled ? value : undefined);
  const start = parseYear(draft.start, minYear, maxYear);
  const end = parseYear(draft.end, minYear, maxYear);
  const hasRange = start !== null && end !== null;
  const rangeStart = hasRange ? Math.min(start, end) : 0;
  const rangeEnd = hasRange ? Math.max(start, end) : 0;
  const width = hasRange ? yearDistance(rangeStart, rangeEnd) + 1 : 0;
  // Stored bets use the existing signed-coordinate scoring limit.
  const crossesEras = rangeStart * rangeEnd < 0;
  const maxWidth = SCORING_CONSTANTS.W_MAX - (crossesEras ? 1 : 0);
  const tooWide = width > maxWidth;
  const valid = hasRange && !tooWide;
  const hints = Math.min(Math.max(Math.floor(hintsUsed), 0), 6) as HintCount;
  const possibleScore = valid
    ? computeScoreBreakdown(rangeStart, rangeEnd, hints).potentialScore
    : null;
  const inactive = disabled || isSubmitting;

  const updateField = (field: YearField, change: Partial<YearDraft>) => {
    const next = { ...draft, [field]: { ...draft[field], ...change } };
    const nextStart = parseYear(next.start, minYear, maxYear);
    const nextEnd = parseYear(next.end, minYear, maxYear);
    if (controlled && nextStart !== null && nextEnd !== null) {
      const range: [number, number] = [Math.min(nextStart, nextEnd), Math.max(nextStart, nextEnd)];
      next.key = `${minYear}:${maxYear}:${range.join(":")}`;
      onChange(range);
    }
    saveDraft(draftId, next.start.text || next.end.text ? next : null);
    setDraft(next);
    setSubmissionError(null);
  };

  // The scale is relative to a date the player supplied. A wider bet can
  // never drift towards the answer. Cross-era scoring follows the shared scorer.
  const direction = start !== null && end !== null && end < start ? -1 : 1;
  const limit = start === null ? 0 : start + direction * (SCORING_CONSTANTS.W_MAX - 1);
  const capacity =
    start === null
      ? SCORING_CONSTANTS.W_MAX
      : 1 + yearDistance(start, Math.max(minYear, Math.min(maxYear, limit || -direction)));
  function resize(span: number) {
    if (start === null) return;
    const next = shiftYear(start, direction * (span - 1));
    if (next < minYear || next > maxYear || Math.abs(start - next) >= SCORING_CONSTANTS.W_MAX)
      return;
    updateField("end", {
      text: String(Math.abs(next)),
      era: next < 0 ? "BC" : "AD",
      touched: false,
    });
    if (span === 1 || span % 5 === 0) playSound("tick", { volume: 0.45 });
  }

  const commitRange = async () => {
    if (!valid || inactive || submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmissionError(null);
    try {
      const committed = await onCommit({ start: rangeStart, end: rangeEnd, hintsUsed: hints });
      if (committed === false) {
        setSubmissionError("We couldn’t confirm your guess was saved. Try again.");
        return;
      }
      saveDraft(draftId, null);
      if (controlled) onChange([0, 0]);
      setDraft(createDraft(`${minYear}:${maxYear}:${controlled ? "0:0" : "internal"}`));
    } catch {
      setSubmissionError("We couldn’t confirm your guess was saved. Try again.");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <section aria-labelledby={`${id}-title`} className={cn("instrument", className)}>
      <h3 id={`${id}-title`} className="instrument-title">
        Your range
      </h3>
      <p id={`${id}-help`} className="text-muted-foreground mt-1 text-sm leading-relaxed">
        Enter a start year, then pick a span or type an end year.
      </p>

      <div className="years">
        {(["start", "end"] as const).map((field) => {
          const entry = draft[field];
          const invalid =
            entry.touched && entry.text !== "" && parseYear(entry, minYear, maxYear) === null;
          const errorId = `${id}-${field}-error`;
          return (
            <div key={field} className="min-w-0">
              <label
                htmlFor={`${id}-${field}`}
                className="text-foreground mb-2 block text-sm font-medium"
              >
                {field === "start" ? "From year" : "To year"}
              </label>
              <input
                id={`${id}-${field}`}
                ref={field === "end" ? endRef : undefined}
                aria-label={field === "start" ? "Start year" : "End year"}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                enterKeyHint="next"
                placeholder="Year"
                value={entry.text}
                disabled={inactive}
                onChange={(event) =>
                  updateField(field, { text: event.target.value, touched: false })
                }
                onBlur={() => updateField(field, { touched: true })}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  if (field === "start") endRef.current?.focus();
                  else if (valid) submitRef.current?.focus();
                }}
                aria-invalid={invalid}
                aria-describedby={invalid ? errorId : `${id}-help`}
                className={cn(
                  "border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/20 h-14 w-full rounded-lg border px-3 font-mono text-2xl tabular-nums outline-none focus-visible:ring-2 disabled:opacity-50 sm:text-3xl",
                  invalid && "border-feedback-error",
                )}
              />
              <EraToggle
                value={entry.era}
                onChange={(era) => updateField(field, { era })}
                disabled={inactive}
                aria-label={field === "start" ? "Start year era" : "End year era"}
                width="full"
                className="mt-2"
              />
              {invalid && (
                <p id={errorId} role="alert" className="text-feedback-error mt-2 text-sm">
                  {`Enter a whole year from ${formatYearStandard(minYear)} to ${formatYearStandard(maxYear)}.`}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {isOneGuessMode && (
        <div className="ruler" hidden={start === null}>
          <input
            type="range"
            aria-label="Range width in years"
            min={1}
            max={Math.max(1, capacity)}
            disabled={inactive || start === null || capacity <= 1}
            value={Math.min(capacity, width || 1)}
            aria-valuetext={width === 1 ? "Exact year" : width + " years"}
            onChange={(e) => resize(Number(e.target.value))}
          />
          <div className="scale">
            {[1, 10, 50, 100, 250].map((span) => (
              <button
                key={span}
                type="button"
                disabled={inactive || !start || span > capacity}
                aria-pressed={width === span}
                onClick={() => {
                  playSound("press");
                  resize(span);
                }}
              >
                {span === 1 ? "Exact" : span + "y"}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* Page translators (Chrome / Google Translate) rewrite text nodes
          asynchronously. Two rules keep this readout honest and crash-free:
          - Every changing number (range, width, points) sits in its own
            translate="no" element, so a late translation can never paint a
            stale value over React's latest one.
          - Each element holds exactly one string child, never JSX text split
            around {expressions}; the only bare text siblings are fixed " "
            separators that live and die with their parent. React then updates
            via textContent instead of deleting individual Text nodes the
            translator already replaced, which threw NotFoundError: removeChild
            (Sentry CHRONDLE-E). */}
      <div
        className="border-border mt-5 min-h-16 border-t pt-4"
        aria-live="polite"
        aria-atomic="true"
      >
        {hasRange ? (
          <>
            <p translate="no" className="notranslate text-foreground text-sm font-medium">
              {formatYearRange(rangeStart, rangeEnd)}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
              <span className="text-muted-foreground">
                <span translate="no" className="notranslate tabular-nums">
                  {width.toLocaleString()}
                </span>{" "}
                <span>{width === 1 ? "year wide" : "years wide"}</span>
              </span>
              {possibleScore !== null && (
                <span className="text-foreground">
                  <strong translate="no" className="notranslate font-mono tabular-nums">
                    {possibleScore}
                  </strong>{" "}
                  <span>pts if correct</span>
                </span>
              )}
            </div>
            {tooWide && (
              <p role="alert" className="text-feedback-error mt-2 text-sm">
                {crossesEras
                  ? `Across BC and AD, choose up to ${maxWidth} years. Within one era, you can choose ${SCORING_CONSTANTS.W_MAX}.`
                  : `Narrow your range to ${maxWidth} years or fewer.`}
              </p>
            )}
          </>
        ) : (
          <p className="text-muted-foreground text-sm leading-relaxed">
            {`Up to ${SCORING_CONSTANTS.W_MAX} years wide. Narrower scores more.`}
          </p>
        )}
      </div>

      <Button
        ref={submitRef}
        type="button"
        onClick={() => {
          if (isOneGuessMode) {
            playSound("press");
            review.current?.showModal();
          } else void commitRange();
        }}
        disabled={!valid || inactive}
        soundCue={false}
        className="ink-btn mt-4 w-full"
      >
        {isSubmitting ? "Saving guess…" : isOneGuessMode ? "Review range →" : "Submit range"}
      </Button>
      {isOneGuessMode && (
        <dialog className="bet-dialog" ref={review} aria-labelledby={id + "-review"}>
          <p className="imprint">One guess · Final check</p>
          <h2 id={id + "-review"} translate="no">
            {valid ? formatYearRange(rangeStart, rangeEnd) : "Check your years"}
          </h2>
          <p translate="no">
            {width === 1 ? "Exact year" : width + " years wide"} · {possibleScore} pts if correct
          </p>
          <p>Once you lock in, the year is revealed and your guess is final.</p>
          <div>
            <button
              type="button"
              className="press"
              onClick={() => {
                playSound("press");
                review.current?.close();
              }}
            >
              Edit range
            </button>
            <button
              type="button"
              className="ink-btn"
              disabled={!valid || inactive}
              onClick={() => {
                review.current?.close();
                playSound("lock");
                void commitRange();
              }}
            >
              Lock in range
            </button>
          </div>
        </dialog>
      )}
      {submissionError && (
        <p role="alert" className="text-feedback-error mt-3 text-sm">
          {submissionError}
        </p>
      )}
    </section>
  );
}
