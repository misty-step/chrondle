"use client";

import { useCallback } from "react";
import { Preloaded, usePreloadedQuery } from "convex/react";
import { useCountdown } from "@/hooks/useCountdown";
import { useDailyStreak } from "@/hooks/useDailyStreak";
import { ReturnTomorrowCard } from "@/components/game/ReturnTomorrowCard";
import { useOrderGame } from "@/hooks/useOrderGame";
import { useToast } from "@/hooks/use-toast";
import { OrderReveal } from "@/components/order/OrderReveal";
import { OrderGameBoard } from "@/components/order/OrderGameBoard";
import { GameModeLayout } from "@/components/GameModeLayout";
import { KeepPlaying } from "@/components/KeepPlaying";
import { LayoutContainer } from "@/components/LayoutContainer";
import { LoadingScreen } from "@/components/LoadingScreen";
import { LoadErrorState } from "@/components/LoadErrorState";
import { useLoadErrorRecovery } from "@/hooks/useLoadErrorRecovery";
import type { ReadyState } from "@/types/orderGameState";

interface OrderGameIslandProps {
  preloadedPuzzle: Preloaded<any>;
}

export function OrderGameIsland({ preloadedPuzzle }: OrderGameIslandProps) {
  const puzzle = usePreloadedQuery(preloadedPuzzle);
  const { addToast } = useToast();
  const { gameState, draftId, finish, reorderEvents, submitAttempt, isSubmitting, lastError } =
    useOrderGame(undefined, puzzle, addToast);
  const { streakData } = useDailyStreak(
    gameState.status === "completed" ? gameState.puzzle.date : undefined,
  );
  const loadError = gameState.status === "error" ? gameState.error : null;
  const retryLoad = useCallback(() => {
    window.location.reload();
  }, []);
  const recovery = useLoadErrorRecovery({
    error: loadError,
    onRetry: retryLoad,
    maxAutoRetries: 0,
  });

  // UTC preload and the player's local day can resolve at different stages.
  // Keep the page identical until the local puzzle and progress are ready.
  if (
    gameState.status === "loading-puzzle" ||
    gameState.status === "loading-auth" ||
    gameState.status === "loading-progress"
  ) {
    return <LoadingScreen intent="order" message="Opening Order…" />;
  }

  if (gameState.status === "error") {
    return (
      <LoadErrorState
        title="Something went wrong"
        message={gameState.error}
        recoverability={recovery.recoverability}
        onRetry={retryLoad}
      />
    );
  }

  if (gameState.status === "completed") {
    return (
      <GameModeLayout
        currentStreak={streakData.currentStreak}
        mode="order"
        puzzleNumber={gameState.puzzle.puzzleNumber}
        isArchive={false}
      >
        <LayoutContainer className="flex max-w-[1120px] flex-col gap-6">
          <OrderReveal
            date={gameState.puzzle.date}
            attempts={gameState.attempts}
            score={gameState.score}
            puzzleNumber={gameState.puzzle.puzzleNumber}
            events={gameState.puzzle.events}
            correctOrder={gameState.correctOrder}
          />
          <OrderReminder currentStreak={streakData.currentStreak} />
          <KeepPlaying currentMode="order" />
        </LayoutContainer>
      </GameModeLayout>
    );
  }

  return (
    <GameModeLayout
      currentStreak={streakData.currentStreak}
      mode="order"
      puzzleNumber={gameState.puzzle.puzzleNumber}
      isArchive={false}
    >
      <LayoutContainer className="flex w-full max-w-[1120px] flex-col gap-6">
        <OrderGameBoard
          gameState={gameState as ReadyState}
          finish={finish}
          draftId={draftId}
          reorderEvents={reorderEvents}
          submitAttempt={submitAttempt}
          isSubmitting={isSubmitting}
          lastError={lastError}
        />
      </LayoutContainer>
    </GameModeLayout>
  );
}

function OrderReminder({ currentStreak }: { currentStreak: number }) {
  const { timeString } = useCountdown();
  return <ReturnTomorrowCard timeString={timeString} mode="order" currentStreak={currentStreak} />;
}
