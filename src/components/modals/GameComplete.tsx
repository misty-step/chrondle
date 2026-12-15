"use client";

import { yearDistance } from "@/lib/eraUtils";
import { formatYearRange, pluralize } from "@/lib/displayFormatting";
import { computeScoreBreakdown } from "@/lib/scoring";
import { useShareGame } from "@/hooks/useShareGame";
import type { HintCount, RangeGuess } from "@/types/range";
import { RangeProximity } from "@/components/game/RangeProximity";
import { playSound } from "@/lib/sound/soundEngine";

interface GameCompleteProps {
  ranges: RangeGuess[];
  totalScore: number;
  hasWon: boolean;
  puzzleNumber?: number;
  targetYear?: number;
  events?: string[];
  isArchive?: boolean;
}

function breakdownFor(range?: RangeGuess) {
  if (!range) return null;
  try {
    return computeScoreBreakdown(
      range.start,
      range.end,
      Math.min(6, Math.max(0, range.hintsUsed ?? 0)) as HintCount,
    );
  } catch {
    // Some previous editions accepted wider bets.
    return null;
  }
}

export function GameComplete({
  ranges,
  totalScore,
  hasWon,
  puzzleNumber,
  targetYear,
  events,
  isArchive,
}: GameCompleteProps) {
  const bet = ranges.at(-1);
  const breakdown = breakdownFor(bet);
  const early = bet && targetYear !== undefined && bet.end < targetYear;
  const distance =
    bet && targetYear !== undefined && !hasWon
      ? yearDistance(early ? bet.end : bet.start, targetYear)
      : 0;
  const { shareGame, shareStatus, isSharing, shareMethod } = useShareGame(
    ranges,
    totalScore,
    hasWon,
    puzzleNumber,
    { edition: isArchive ? "archive" : "daily" },
  );
  const outcome = hasWon
    ? bet?.start === bet?.end
      ? "Exact hit"
      : "In range"
    : distance
      ? pluralize(distance, "year") + (early ? " too early" : " too late")
      : "Miss";
  return (
    <section className="receipt">
      <div className="book-line">
        <h2>{outcome}</h2>
        <strong translate="no">{totalScore} pts</strong>
      </div>
      {bet && (
        <>
          <p>
            Your bet · <span translate="no">{formatYearRange(bet.start, bet.end)}</span>
          </p>
          <RangeProximity rangeStart={bet.start} rangeEnd={bet.end} targetYear={targetYear} />
        </>
      )}
      {breakdown && bet && (
        <div className="calculation">
          <span>
            After {pluralize(breakdown.hintsUsed, "extra clue")}
            <b>{breakdown.cappedScore} pts</b>
          </span>
          <span>
            {pluralize(yearDistance(bet.start, bet.end) + 1, "year")} wide
            <b>{breakdown.potentialScore} pts</b>
          </span>
          <span>
            {hasWon ? "Hit" : "Miss"}
            <b>{totalScore} pts</b>
          </span>
        </div>
      )}
      <button
        className="ink-btn"
        disabled={isSharing}
        onClick={() => {
          playSound("press");
          void shareGame();
        }}
      >
        {isSharing
          ? "Sharing…"
          : shareStatus === "error"
            ? "Try sharing again"
            : shareStatus === "success"
              ? shareMethod === "webshare"
                ? "Shared"
                : "Copied to clipboard"
              : "Share result"}
      </button>
      {events?.length ? (
        <details>
          <summary onClick={() => playSound("whoosh")}>Read all {events.length} stories</summary>
          <ol>
            {events.map((event, i) => (
              <li key={i}>
                <small>{i + 1}</small>
                <span>{event}</span>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {ranges.length > 1 && (
        <details>
          <summary>Previous windows</summary>
          <ol>
            {ranges.slice(0, -1).map((past, i) => (
              <li key={i}>
                {formatYearRange(past.start, past.end)} · {past.score} pts
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
