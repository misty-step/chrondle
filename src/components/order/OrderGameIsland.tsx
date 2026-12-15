"use client";

import { useCallback, useState } from "react";
import { Preloaded, usePreloadedQuery } from "convex/react";
import { useOrderGame } from "@/hooks/useOrderGame";
import { useToast } from "@/hooks/use-toast";
import { useWebShare } from "@/hooks/useWebShare";
import { OrderReveal } from "@/components/order/OrderReveal";
import { OrderGameBoard } from "@/components/order/OrderGameBoard";
import { GameModeLayout } from "@/components/GameModeLayout";
import { KeepPlaying } from "@/components/KeepPlaying";
import { LayoutContainer } from "@/components/LayoutContainer";
import { LoadingScreen } from "@/components/LoadingScreen";
import { LoadErrorState } from "@/components/LoadErrorState";
import { useLoadErrorRecovery } from "@/hooks/useLoadErrorRecovery";
import { generateOrderShareText } from "@/lib/sharing";
import type { ReadyState } from "@/types/orderGameState";

interface OrderGameIslandProps {
  preloadedPuzzle: Preloaded<any>;
}

export function OrderGameIsland({ preloadedPuzzle }: OrderGameIslandProps) {
  const puzzle = usePreloadedQuery(preloadedPuzzle);
  const { addToast } = useToast();
  const { share, shareMethod } = useWebShare();
  const { gameState, draftId, finish, reorderEvents, submitAttempt, isSubmitting, lastError } =
    useOrderGame(undefined, puzzle, addToast);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const loadError = gameState.status === "error" ? gameState.error : null;
  const retryLoad = useCallback(() => {
    window.location.reload();
  }, []);
  const recovery = useLoadErrorRecovery({
    error: loadError,
    onRetry: retryLoad,
    maxAutoRetries: 0,
  });

  if (gameState.status === "loading-puzzle") {
    return (
      <LoadingScreen
        intent="order"
        stage="fetching"
        message="Loading Order puzzle…"
        subMessage="Fetching events and your progress"
      />
    );
  }

  if (gameState.status === "loading-auth" || gameState.status === "loading-progress") {
    return (
      <LoadingScreen
        intent="order"
        stage="hydrating"
        message="Preparing your Order session…"
        subMessage="Restoring your progress"
      />
    );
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
    const handleShare = async () => {
      const text = generateOrderShareText({
        puzzleNumber: gameState.puzzle.puzzleNumber,
        score: gameState.score,
        attempts: gameState.attempts,
      });

      const success = await share(text);

      if (success) {
        setShareFeedback(shareMethod === "webshare" ? "Shared!" : "Copied to clipboard!");
      } else {
        setShareFeedback("Share failed. Try again.");
      }
    };

    return (
      <GameModeLayout mode="order" puzzleNumber={gameState.puzzle.puzzleNumber} isArchive={false}>
        <LayoutContainer className="flex max-w-[1120px] flex-col gap-6">
          <OrderReveal
            attempts={gameState.attempts}
            score={gameState.score}
            puzzleNumber={gameState.puzzle.puzzleNumber}
            onShare={handleShare}
            events={gameState.puzzle.events}
            correctOrder={gameState.correctOrder}
          />
          {shareFeedback && (
            <p className="text-muted-foreground text-center text-sm" role="status">
              {shareFeedback}
            </p>
          )}
          <KeepPlaying currentMode="order" />
        </LayoutContainer>
      </GameModeLayout>
    );
  }

  return (
    <GameModeLayout mode="order" puzzleNumber={gameState.puzzle.puzzleNumber} isArchive={false}>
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
