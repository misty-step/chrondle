"use client";

import { ArchiveNav } from "@/components/archive/ArchiveNav";
import React, { useRef, useState } from "react";
import { useRangeGame } from "@/hooks/useRangeGame";
import { AppHeader } from "@/components/AppHeader";
import { Footer } from "@/components/Footer";
import { LoadingShell } from "@/components/LoadingShell";
import { GameLayout } from "@/components/GameLayout";
import { LiveAnnouncer } from "@/components/kit/LiveAnnouncer";
import { useVictoryConfetti } from "@/hooks/useVictoryConfetti";
import { useScreenReaderAnnouncements } from "@/hooks/useScreenReaderAnnouncements";
import { formatYear } from "@/lib/displayFormatting";
import { ConfettiRef } from "@/components/magicui/confetti";
import { ArchivePuzzleUnavailable } from "@/components/ArchivePuzzleUnavailable";

interface ClassicArchivePuzzleClientProps {
  puzzleNumber: number;
  last?: number;
}

export function ClassicArchivePuzzleClient({
  puzzleNumber,
  last,
}: ClassicArchivePuzzleClientProps) {
  // A friend further east can share a puzzle that is not in this archive yet.
  const ahead = last !== undefined && puzzleNumber > last;
  const confettiRef = useRef<ConfettiRef>(null);
  // Use the game hook - fetches archive puzzle by number client-side
  const chrondle = useRangeGame(puzzleNumber);
  const gameState = chrondle.gameState;

  const isLoading =
    gameState.status === "loading-puzzle" ||
    gameState.status === "loading-auth" ||
    gameState.status === "loading-progress";
  const targetYear = gameState.status === "ready" ? gameState.puzzle.targetYear : 0;

  const [acceptedDraft, setAcceptedDraft] = useState<string | null>(null);
  useVictoryConfetti(confettiRef, {
    hasWon: gameState.status === "ready" ? gameState.hasWon : false,
    isGameComplete: gameState.status === "ready" ? gameState.isComplete : false,
    isMounted: true,
    guessCount: gameState.status === "ready" ? gameState.ranges.length : 0,
    disabled: acceptedDraft !== chrondle.draftId,
  });

  const [screenReaderLastRangeCount, setScreenReaderLastRangeCount] = useState(0);
  const rangeAnnouncement = useScreenReaderAnnouncements({
    ranges: gameState.status === "ready" ? gameState.ranges : [],
    lastRangeCount: screenReaderLastRangeCount,
    setLastRangeCount: setScreenReaderLastRangeCount,
  });

  if (gameState.status === "error") {
    return (
      <ArchivePuzzleUnavailable
        puzzleNumber={puzzleNumber}
        error={gameState.error}
        archiveHref="/archive"
      />
    );
  }

  if (isLoading || gameState.status !== "ready") {
    return <LoadingShell intent="classic" message={`Loading puzzle #${puzzleNumber}…`} />;
  }

  const successAnnouncement =
    gameState.status === "ready" && gameState.hasWon && (gameState.ranges.at(-1)?.score ?? 0) > 0
      ? `Correct! The year was ${formatYear(targetYear)}`
      : "";
  const liveAnnouncement = successAnnouncement || rangeAnnouncement;

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <GameLayout
        draftId={chrondle.draftId}
        gameState={{
          puzzle: { ...gameState.puzzle, year: gameState.puzzle.targetYear },
          guesses: gameState.guesses,
          ranges: gameState.ranges,
          isGameOver: gameState.isComplete,
          totalScore: gameState.totalScore,
        }}
        isGameComplete={gameState.isComplete}
        hasWon={gameState.hasWon}
        isLoading={isLoading}
        error={null}
        onRangeCommit={async (input) => {
          const accepted = await chrondle.submitRange(input);
          if (accepted && chrondle.draftId) setAcceptedDraft(chrondle.draftId);
          return accepted;
        }}
        confettiRef={confettiRef}
        isArchive={true}
        headerContent={
          <>
            <AppHeader isArchive={!ahead} mode="classic" puzzleNumber={puzzleNumber} />
            {!ahead && <ArchiveNav puzzleNumber={puzzleNumber} last={last} />}
          </>
        }
      />
      <LiveAnnouncer message={liveAnnouncement} />
      <Footer />
    </div>
  );
}
