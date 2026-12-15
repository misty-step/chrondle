"use client";

import Link from "next/link";
import { LoadingShell } from "@/components/LoadingShell";
import { useTodaysPuzzle } from "@/hooks/useTodaysPuzzle";
import { useTodaysOrderPuzzle } from "@/hooks/useTodaysOrderPuzzle";
import { ClassicArchivePuzzleClient } from "@/components/classic/ClassicArchivePuzzleClient";
import { ArchiveOrderPuzzleClient } from "@/components/order/ArchiveOrderPuzzleClient";

interface EntryProps {
  puzzleNumber: number;
}

// Wait for the player's local edition before requesting any numbered puzzle.
// The backend's latest published number can be tomorrow in this time zone.
export function ClassicEntry({ puzzleNumber }: EntryProps) {
  const today = useTodaysPuzzle();
  return <Entry mode="classic" puzzleNumber={puzzleNumber} today={today} />;
}

export function OrderEntry({ puzzleNumber }: EntryProps) {
  const today = useTodaysOrderPuzzle();
  return <Entry mode="order" puzzleNumber={puzzleNumber} today={today} />;
}

function Entry({
  mode,
  puzzleNumber,
  today,
}: EntryProps & {
  mode: "classic" | "order";
  today: { puzzle: { puzzleNumber: number } | null; isLoading: boolean };
}) {
  const last = today.puzzle && today.puzzle.puzzleNumber - 1;
  if (today.isLoading) {
    return <LoadingShell intent={mode} message="Checking the local edition…" />;
  }
  if (last === null || puzzleNumber > last) {
    const isToday = today.puzzle?.puzzleNumber === puzzleNumber;
    return (
      <main className={"edition " + mode}>
        <h1 className="question">{isToday ? "This is today’s puzzle" : "Outside the archive"}</h1>
        <p className="directions">The archive runs through yesterday in your time zone.</p>
        <div className="continuation">
          <Link href={"/" + mode}>Play today’s {mode === "order" ? "Order" : "Classic"}</Link>
          <Link href={mode === "order" ? "/archive/order" : "/archive"}>Back to archive</Link>
        </div>
      </main>
    );
  }
  const props = { puzzleNumber, last };
  return mode === "classic" ? (
    <ClassicArchivePuzzleClient key={puzzleNumber} {...props} />
  ) : (
    <ArchiveOrderPuzzleClient key={puzzleNumber} {...props} />
  );
}
