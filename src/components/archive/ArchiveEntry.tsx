"use client";

import { LoadingShell } from "@/components/LoadingShell";
import { GameIsland } from "@/components/GameIsland";
import { OrderDaily } from "@/components/order/OrderGameIsland";
import { useTodaysPuzzle } from "@/hooks/useTodaysPuzzle";
import { useTodaysOrderPuzzle } from "@/hooks/useTodaysOrderPuzzle";
import { usePuzzleData } from "@/hooks/data/usePuzzleData";
import { useOrderPuzzleData } from "@/hooks/data/useOrderPuzzleData";
import { ClassicArchivePuzzleClient } from "@/components/classic/ClassicArchivePuzzleClient";
import { ArchiveOrderPuzzleClient } from "@/components/order/ArchiveOrderPuzzleClient";

interface EntryProps {
  puzzleNumber: number;
}

// Every shared result points at a numbered puzzle, so a number always opens
// that exact puzzle. Today's plays as the daily game, streak included. A friend
// further east can already be on tomorrow's; theirs opens too, but only the
// link leads there: the archive itself still ends at yesterday.
export function ClassicEntry({ puzzleNumber }: EntryProps) {
  const today = useTodaysPuzzle();
  // Ask for the puzzle alongside today's number, not after it.
  usePuzzleData(puzzleNumber);
  if (today.isLoading) return <LoadingShell intent="classic" message="Opening Classic…" />;
  if (today.puzzle?.puzzleNumber === puzzleNumber) return <GameIsland />;
  return (
    <ClassicArchivePuzzleClient
      key={puzzleNumber}
      puzzleNumber={puzzleNumber}
      last={today.puzzle ? today.puzzle.puzzleNumber - 1 : undefined}
    />
  );
}

export function OrderEntry({ puzzleNumber }: EntryProps) {
  const today = useTodaysOrderPuzzle();
  useOrderPuzzleData(puzzleNumber);
  if (today.isLoading) return <LoadingShell intent="order" message="Opening Order…" />;
  if (today.puzzle?.puzzleNumber === puzzleNumber) return <OrderDaily />;
  return (
    <ArchiveOrderPuzzleClient
      key={puzzleNumber}
      puzzleNumber={puzzleNumber}
      last={today.puzzle ? today.puzzle.puzzleNumber - 1 : undefined}
    />
  );
}
