"use client";

import React from "react";
import { ArchiveNav } from "@/components/archive/ArchiveNav";
import type { OrderPuzzle, ReadyState } from "@/types/orderGameState";
import { useOrderGame } from "@/hooks/useOrderGame";
import { useToast } from "@/hooks/use-toast";
import { OrderReveal } from "@/components/order/OrderReveal";
import { OrderGameBoard } from "@/components/order/OrderGameBoard";
import { AppHeader } from "@/components/AppHeader";
import { LayoutContainer } from "@/components/LayoutContainer";
import { LoadingScreen } from "@/components/LoadingScreen";
import { ArchivePuzzleUnavailable } from "@/components/ArchivePuzzleUnavailable";
import { Footer } from "@/components/Footer";
import { ArchiveErrorBoundary } from "@/components/ArchiveErrorBoundary";

interface ArchiveOrderPuzzleClientProps {
  puzzleNumber: number;
  last?: number;
  initialPuzzle?: OrderPuzzle;
}

export function ArchiveOrderPuzzleClient({
  puzzleNumber,
  initialPuzzle,
  last,
}: ArchiveOrderPuzzleClientProps): React.ReactElement {
  // A friend further east can share a puzzle that is not in this archive yet.
  const ahead = last !== undefined && puzzleNumber > last;
  const { addToast } = useToast();
  const { gameState, draftId, finish, reorderEvents, submitAttempt, isSubmitting, lastError } =
    useOrderGame(puzzleNumber, initialPuzzle, addToast);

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
      <ArchivePuzzleUnavailable
        puzzleNumber={puzzleNumber}
        error={gameState.error}
        archiveHref="/archive/order"
      />
    );
  }

  if (gameState.status === "completed") {
    return (
      <div className="bg-background flex min-h-screen flex-col">
        <AppHeader puzzleNumber={gameState.puzzle.puzzleNumber} isArchive={!ahead} mode="order" />
        <main className="flex-1 py-6">
          <LayoutContainer className="flex max-w-3xl flex-col gap-6">
            {!ahead && <ArchiveNav order puzzleNumber={puzzleNumber} last={last} />}
            <OrderReveal
              date={gameState.puzzle.date}
              attempts={gameState.attempts}
              score={gameState.score}
              puzzleNumber={gameState.puzzle.puzzleNumber}
              isArchive={true}
              events={gameState.puzzle.events}
              correctOrder={gameState.correctOrder}
            />
          </LayoutContainer>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <ArchiveErrorBoundary>
      <div className="bg-background flex min-h-screen flex-col">
        <AppHeader puzzleNumber={gameState.puzzle.puzzleNumber} isArchive={!ahead} mode="order" />
        <main
          className="flex-1 py-6"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}
        >
          <LayoutContainer className="flex w-full max-w-[1120px] flex-col gap-6">
            {!ahead && <ArchiveNav order puzzleNumber={puzzleNumber} last={last} />}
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
        </main>
        <Footer />
      </div>
    </ArchiveErrorBoundary>
  );
}
