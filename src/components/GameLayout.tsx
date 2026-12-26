"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { DiscoveryNote } from "./atlas/DiscoveryNote";
import { Closer } from "./classic/Closer";
import { completedTrail, loadTrail } from "@/lib/closer";
import { LoadingShell } from "./LoadingShell";
import { GameInstructions } from "@/components/GameInstructions";
import { KeepPlaying } from "@/components/KeepPlaying";
import { ClueBook } from "@/components/classic/ClueBook";
import { readDraft, saveDraft } from "@/lib/edition";
import { Confetti, ConfettiRef } from "@/components/magicui/confetti";
import { GameComplete } from "@/components/modals/GameComplete";
import { validateGameLayoutProps } from "@/lib/propValidation";
import type { RangeGuess } from "@/types/range";
import { playSound } from "@/lib/sound/soundEngine";
import { ReturnTomorrowCard } from "@/components/game/ReturnTomorrowCard";
import { HistoricalContextCard } from "@/components/HistoricalContextCard";
import { reportClassicSubmissionError } from "@/lib/classicSubmissionReporting";
import { analytics, AnalyticsEvent } from "@/lib/analytics";

// Only load the old board to resume a previously started range.
const RangeInput = dynamic(
  () => import("@/components/game/RangeInput").then((m) => ({ default: m.RangeInput })),
  { ssr: true },
);

export interface GameLayoutProps {
  draftId?: string;
  // Core game state
  gameState: {
    puzzle: {
      year: number;
      events: string[];
      puzzleNumber?: number;
      date?: string;
      historicalContext?: string;
    } | null;
    guesses: number[];
    guessCount?: number;
    ranges: RangeGuess[];
    isGameOver: boolean;
    totalScore: number;
  };
  isGameComplete: boolean;
  hasWon: boolean;
  isLoading: boolean;
  error: string | null;

  // Actions
  onRangeCommit: (range: {
    start: number;
    end: number;
    hintsUsed: number;
    guessCount?: number;
  }) => void | Promise<boolean>;

  // Optional header content (nav controls for archive, settings for homepage)
  headerContent?: React.ReactNode;

  // Optional footer content
  footerContent?: React.ReactNode;

  // Validation error handler
  onValidationError?: (message: string) => void;

  // Confetti config
  confettiRef?: React.RefObject<ConfettiRef>;

  // Debug mode
  debugMode?: boolean;

  // Countdown data
  countdown?: {
    timeString: string;
    isComplete: boolean;
    isLoading: boolean;
    error: string | null;
  };

  // Archive indicator
  isArchive?: boolean;

  /** Live streak from the page's streak instance (post-completion value) */
  currentStreak?: number;
}

export function GameLayout(props: GameLayoutProps) {
  if (props.isLoading || !props.gameState.puzzle)
    return <LoadingShell inline message="Opening Classic…" intent="classic" />;
  return <ClassicSession key={props.draftId ?? props.gameState.puzzle?.puzzleNumber} {...props} />;
}

function ClassicSession(props: GameLayoutProps) {
  // Validate props in development
  validateGameLayoutProps(props);

  const {
    gameState,
    isGameComplete,
    hasWon,
    isLoading,
    onRangeCommit,
    headerContent,
    footerContent,
    confettiRef,
    countdown,
    isArchive = false,
    currentStreak,
  } = props;

  const clueKey = props.draftId && props.draftId + ".clues";
  const [hintsRevealed, setHints] = useState(() => {
    const saved = readDraft(clueKey);
    return typeof saved === "number" &&
      Number.isInteger(saved) &&
      saved > 0 &&
      saved < Math.min(7, gameState.puzzle?.events.length ?? 0)
      ? saved
      : 0;
  });

  const [resume, setResume] = useState(false);
  const [pending, setPending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [savedRange] = useState(() => Boolean(readDraft(props.draftId) || hintsRevealed));
  const targetYear = gameState.puzzle?.year ?? 0;
  const totalScore = gameState.totalScore ?? 0;
  const puzzleNumber = gameState.puzzle?.puzzleNumber;

  const record = gameState.ranges.at(-1);
  const exactWin = hasWon && record?.start === targetYear && record.end === targetYear;
  const clues = Math.min(6, gameState.puzzle?.events.length ?? 0);
  const localWin =
    exactWin &&
    loadTrail(props.draftId && props.draftId + ".closer", clues, targetYear).solved === targetYear;
  // Browser wins store the individual guesses locally. Multi-row API wins
  // carry their own history, even if a different draft exists on this device.
  const savedTrail =
    isGameComplete &&
    exactWin &&
    !pending &&
    !confirmed &&
    (!localWin || gameState.ranges.length > 1)
      ? completedTrail(gameState.ranges, gameState.guessCount, clues, targetYear)
      : undefined;
  const restored = localWin || !!savedTrail;
  const legacy = !pending && !confirmed && (isGameComplete ? !restored : resume || !!record);

  async function solve(count: number) {
    setPending(true);
    try {
      const accepted = await onRangeCommit({
        start: targetYear,
        end: targetYear,
        hintsUsed: 0,
        guessCount: count,
      });
      if (!accepted) return false;
      setConfirmed(true);
      saveDraft(clueKey, null);
      saveDraft(props.draftId, null);
      try {
        analytics.track(AnalyticsEvent.GUESS_SUBMITTED, { mode: "classic" });
        analytics.track(AnalyticsEvent.GAME_COMPLETED, {
          mode: "classic",
          guessCount: count,
          won: true,
        });
      } catch {
        reportClassicSubmissionError("analytics");
      }
      return true;
    } finally {
      setPending(false);
    }
  }

  function reveal() {
    const next = hintsRevealed + 1;
    setHints(next);
    saveDraft(clueKey, next);
    analytics.track(AnalyticsEvent.HINT_VIEWED, { mode: "classic", hintNumber: next });
  }

  // After the one-shot guess is locked in, move focus to the results
  // summary - the next useful continuation point once RangeInput itself
  // unmounts. tabIndex=-1 makes the wrapper programmatically focusable
  // without adding it to the tab order.
  const resultsRef = useRef<HTMLDivElement>(null);
  const wasGameComplete = useRef(isGameComplete);
  const submittedHere = useRef(false);
  const handleRangeCommit: GameLayoutProps["onRangeCommit"] = async (range) => {
    submittedHere.current = true;
    const accepted = await onRangeCommit(range);
    if (accepted === true) {
      saveDraft(clueKey, null);
      try {
        analytics.track(AnalyticsEvent.GUESS_SUBMITTED, { mode: "classic" });
        analytics.track(AnalyticsEvent.GAME_COMPLETED, {
          mode: "classic",
          guessCount: 1,
          won: targetYear >= range.start && targetYear <= range.end,
        });
      } catch {
        reportClassicSubmissionError("analytics");
      }
    }
    return accepted === true;
  };
  useEffect(() => {
    if (isGameComplete && !wasGameComplete.current) {
      resultsRef.current?.focus();
      if (submittedHere.current) playSound(hasWon ? "success" : "miss");
      submittedHere.current = false;
    }
    wasGameComplete.current = isGameComplete;
  }, [hasWon, isGameComplete]);

  return (
    <div className="bg-background flex flex-1 flex-col">
      {/* Optional header content */}
      {headerContent && <div>{headerContent}</div>}

      <div className="play-sheet classic" role={isArchive ? "main" : undefined}>
        <h1 className="sr-only">Chrondle Classic</h1>
        {!legacy && gameState.puzzle ? (
          <>
            <Closer
              draftId={props.draftId}
              events={gameState.puzzle.events}
              date={gameState.puzzle.date}
              context={gameState.puzzle.historicalContext}
              answer={targetYear}
              number={puzzleNumber}
              archive={isArchive}
              complete={confirmed || restored}
              savedTrail={savedTrail}
              onSolve={solve}
            >
              <HistoricalContextCard context={gameState.puzzle.historicalContext} />
              {!isArchive && (
                <ReturnTomorrowCard
                  timeString={countdown?.timeString ?? ""}
                  mode="classic"
                  currentStreak={currentStreak}
                />
              )}
              <KeepPlaying currentMode="classic" />
            </Closer>
            {savedRange && !isGameComplete && !confirmed && (
              <button
                disabled={pending}
                className="plain-action resume-range"
                onClick={() => setResume(true)}
              >
                Resume saved range
              </button>
            )}
          </>
        ) : !isGameComplete ? (
          <div className="spread">
            <section className="reading">
              {!record && (
                <button className="plain-action" onClick={() => setResume(false)}>
                  Play the new Classic
                </button>
              )}
              <GameInstructions />
              {gameState.puzzle ? (
                <ClueBook
                  year={targetYear}
                  events={gameState.puzzle.events}
                  disabled={isLoading}
                  paid={hintsRevealed}
                  reveal={reveal}
                />
              ) : (
                <p role="status">Opening the puzzle…</p>
              )}
            </section>
            <RangeInput
              onCommit={handleRangeCommit}
              disabled={isLoading}
              draftId={props.draftId}
              hintsUsed={hintsRevealed}
              isOneGuessMode
            />
          </div>
        ) : (
          <div className="results">
            <div
              ref={resultsRef}
              tabIndex={-1}
              data-testid="results-focus-anchor"
              className="outline-none"
            >
              <GameInstructions isGameComplete hasWon={hasWon} targetYear={targetYear} />
              <GameComplete
                ranges={gameState.ranges}
                totalScore={totalScore}
                hasWon={hasWon}
                puzzleNumber={puzzleNumber}
                targetYear={targetYear}
                events={gameState.puzzle?.events}
              />
            </div>
            {gameState.puzzle && puzzleNumber && (
              <DiscoveryNote
                edition={{
                  mode: "Classic",
                  number: puzzleNumber,
                  date: gameState.puzzle.date,
                  archive: isArchive,
                  context: gameState.puzzle.historicalContext,
                  stories: gameState.puzzle.events.map((text) => ({ year: targetYear, text })),
                }}
              />
            )}
            <HistoricalContextCard context={gameState.puzzle?.historicalContext} />
            {!isArchive && (
              <ReturnTomorrowCard
                timeString={countdown?.timeString ?? ""}
                mode="classic"
                currentStreak={currentStreak}
              />
            )}
            <KeepPlaying currentMode="classic" />
          </div>
        )}
      </div>

      {/* Optional footer content */}
      {footerContent}

      {/* Victory Confetti - Always with manualstart=true */}
      {confettiRef && (
        <Confetti
          ref={confettiRef}
          className="pointer-events-none fixed inset-0 z-50"
          style={{
            width: "100%",
            height: "100%",
            position: "fixed",
            top: 0,
          }}
          manualstart={true}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
