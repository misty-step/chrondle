"use client";

/**
 * GameIsland - Main Client-Side Game Component
 *
 * Deep module that orchestrates all game interactivity.
 * No props required - fetches puzzle by local date internally.
 *
 * Architecture: No SSR preload. Always fetches by local date.
 * This eliminates timezone mismatch bugs at the cost of a brief
 * loading skeleton on first render.
 */

import { useState, useEffect, useCallback, useRef, useMemo, lazy } from "react";
import { useRangeGame } from "@/hooks/useRangeGame";
import { isReady, getPuzzle } from "@/types/gameState";
import { useAppAuth } from "@/lib/auth/client";
import { getLocalDateString } from "@/lib/time/dailyDate";
import { useStreak } from "@/hooks/useStreak";
import { useCountdown } from "@/hooks/useCountdown";
import { useVictoryConfetti } from "@/hooks/useVictoryConfetti";
import { useScreenReaderAnnouncements } from "@/hooks/useScreenReaderAnnouncements";
import { useLoadErrorRecovery } from "@/hooks/useLoadErrorRecovery";
import { reportClassicSubmissionError } from "@/lib/classicSubmissionReporting";
import { logger } from "@/lib/logger";
import { AchievementModal, LazyModalWrapper } from "@/components/LazyModals";
import { GameLayout, LiveAnnouncer } from "@/components/LazyComponents";
import { ConfettiRef } from "@/components/magicui/confetti";
import { GameModeLayout } from "@/components/GameModeLayout";
import { LoadErrorState } from "@/components/LoadErrorState";
import { useClientSnapshot, useHydrated } from "@/hooks/useClientSnapshot";

// Lazy load AnalyticsDashboard for development/debug mode only
const AnalyticsDashboard = lazy(() =>
  import("@/components/AnalyticsDashboard").then((m) => ({
    default: m.AnalyticsDashboard,
  })),
);

export function GameIsland() {
  // Debug state
  const debugMode = useClientSnapshot(
    () => new URLSearchParams(window.location.search).get("debug") === "true",
    () => false,
  );

  // Confetti ref for victory celebration
  const confettiRef = useRef<ConfettiRef>(null);

  // Core game hook - fetches puzzle by local date, no preload
  const { gameState, submitRange, resetGame, draftId } = useRangeGame();

  // Derive display state from gameState
  // Use getPuzzle() to show puzzle during auth/progress loading (no flash)
  const gameLogic = useMemo(() => {
    const ready = isReady(gameState);

    const puzzle = getPuzzle(gameState);

    return {
      // Core game state for GameLayout
      // Puzzle is available during loading-auth and loading-progress (no flash!)
      gameState: puzzle
        ? {
            puzzle: { ...puzzle, year: puzzle.targetYear },
            guesses: ready ? gameState.guesses : [],
            guessCount: ready ? gameState.guessCount : undefined,
            ranges: ready ? gameState.ranges : [],
            isGameOver: ready ? gameState.isComplete : false,
            totalScore: ready ? gameState.totalScore : 0,
          }
        : {
            puzzle: null,
            guesses: [],
            ranges: [],
            isGameOver: false,
            totalScore: 0,
          },

      // Loading state - only loading-puzzle blocks the UI
      isLoading: gameState.status === "loading-puzzle",

      // Error state
      error: gameState.status === "error" ? gameState.error : null,

      // Derive completion and the visible puzzle from the same snapshot.
      isGameComplete: ready ? gameState.isComplete : false,
      hasWon: ready ? gameState.hasWon : false,

      // Actions
      submitRange,
      resetGame,
    };
  }, [gameState, submitRange, resetGame]);

  // Puzzle info for header - show as soon as puzzle is available (not just when ready)
  const puzzle = getPuzzle(gameState);
  const puzzleNumber = puzzle?.puzzleNumber;
  const puzzleDate = puzzle?.date;

  // Streak system
  const { streakData, updateStreak, hasNewAchievement, newAchievement, clearNewAchievement } =
    useStreak();

  // Countdown for next puzzle
  const countdown = useCountdown();

  // UI state
  const [, setValidationError] = useState("");

  // Award only an accepted submission made here. Restores and other tabs are reads.
  const [acceptedDraft, setAcceptedDraft] = useState<string | null>(null);
  const submitAcceptedRange = useCallback(
    async (input: { start: number; end: number; hintsUsed: number; guessCount?: number }) => {
      const accepted = await submitRange(input);
      if (accepted && puzzle) {
        const won = puzzle.targetYear >= input.start && puzzle.targetYear <= input.end;
        try {
          logger.info(`Game complete: ${won ? "Won" : "Lost"} in 1 range attempt`);
        } catch {
          reportClassicSubmissionError("after_save");
        }
        if (won && draftId) setAcceptedDraft(draftId);
        updateStreak(won, puzzle.date);
      }
      return accepted;
    },
    [submitRange, puzzle, updateStreak, draftId],
  );

  // A guest who already solved today's puzzle from a friend's link, before this
  // day began here, still earns the day. Accounts are credited by the server.
  const { isLoaded, isSignedIn } = useAppAuth();
  const { lastPlayedDate } = streakData;
  useEffect(() => {
    if (
      isLoaded &&
      !isSignedIn &&
      gameLogic.hasWon &&
      puzzleDate === getLocalDateString() &&
      lastPlayedDate < puzzleDate
    ) {
      updateStreak(true);
    }
  }, [isLoaded, isSignedIn, gameLogic.hasWon, puzzleDate, lastPlayedDate, updateStreak]);

  const isMounted = useHydrated();

  // Victory confetti effect
  useVictoryConfetti(confettiRef, {
    hasWon: gameLogic.hasWon,
    isGameComplete: gameLogic.isGameComplete,
    isMounted,
    guessCount: gameLogic.gameState.ranges.length,
    disabled: acceptedDraft !== draftId,
  });

  // Track last range count for screen reader announcements
  const [screenReaderLastRangeCount, setScreenReaderLastRangeCount] = useState(0);

  // Screen reader announcements
  const announcement = useScreenReaderAnnouncements({
    ranges: gameLogic.gameState.ranges,
    lastRangeCount: screenReaderLastRangeCount,
    setLastRangeCount: setScreenReaderLastRangeCount,
  });

  useEffect(() => {
    if (debugMode) {
      logger.debug("Debug mode enabled via URL parameter");
    }
  }, [debugMode]);

  const retryLoad = useCallback(() => {
    window.location.reload();
  }, []);

  const recovery = useLoadErrorRecovery({
    error: gameLogic.error,
    onRetry: retryLoad,
    maxAutoRetries: 0,
  });

  return (
    <GameModeLayout
      mode="classic"
      puzzleNumber={puzzleNumber}
      puzzleDate={puzzleDate}
      currentStreak={streakData.currentStreak}
      isDebugMode={debugMode}
      _confettiRef={confettiRef}
      modals={
        <LazyModalWrapper>
          <AchievementModal
            isOpen={hasNewAchievement}
            onClose={clearNewAchievement}
            achievement={newAchievement || ""}
          />
        </LazyModalWrapper>
      }
      screenReaderAnnouncements={
        <LiveAnnouncer
          message={
            gameLogic.hasWon &&
            gameLogic.gameState.ranges.at(-1)?.start === gameLogic.gameState.ranges.at(-1)?.end
              ? ""
              : announcement
          }
        />
      }
      debugContent={<AnalyticsDashboard />}
    >
      {!gameLogic.isLoading && gameLogic.error && (
        <LoadErrorState
          title="Unable to Load Puzzle"
          message={gameLogic.error}
          recoverability={recovery.recoverability}
          onRetry={retryLoad}
        />
      )}

      {!gameLogic.error && (
        <GameLayout
          draftId={draftId}
          gameState={gameLogic.gameState}
          isGameComplete={gameLogic.isGameComplete}
          hasWon={gameLogic.hasWon}
          isLoading={!isReady(gameState)}
          error={gameLogic.error}
          onRangeCommit={submitAcceptedRange}
          countdown={countdown}
          confettiRef={confettiRef}
          onValidationError={setValidationError}
          currentStreak={streakData.currentStreak}
        />
      )}
    </GameModeLayout>
  );
}
