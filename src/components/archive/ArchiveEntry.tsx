"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingShell } from "@/components/LoadingShell";
import { useTodaysPuzzle } from "@/hooks/useTodaysPuzzle";
import { useTodaysOrderPuzzle } from "@/hooks/useTodaysOrderPuzzle";
import { ClassicArchivePuzzleClient } from "@/components/classic/ClassicArchivePuzzleClient";
import { ArchiveOrderPuzzleClient } from "@/components/order/ArchiveOrderPuzzleClient";
import { getDaysOpenAhead } from "@/lib/time/dailyDate";

interface EntryProps {
  puzzleNumber: number;
}

// Every shared result links here by puzzle number. Wait for the player's local
// edition first: the same number is a past puzzle for one friend, today's for
// another, and tomorrow's for a third whose day has not turned yet.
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
  const router = useRouter();
  const current = today.puzzle?.puzzleNumber;
  const isToday = current === puzzleNumber;
  // Today's puzzle belongs to the daily page, where it counts for the streak.
  useEffect(() => {
    if (isToday) router.replace("/" + mode);
  }, [isToday, mode, router]);

  if (isToday) {
    return <LoadingShell intent={mode} message={`Opening puzzle #${puzzleNumber}…`} />;
  }
  if (today.isLoading) {
    return <LoadingShell intent={mode} message="Checking the local edition…" />;
  }
  if (current === undefined || puzzleNumber > current + getDaysOpenAhead()) {
    return (
      <main className={"edition " + mode}>
        <h1 className="question">Outside the archive</h1>
        <p className="directions">The archive runs through yesterday in your time zone.</p>
        <div className="continuation">
          <Link href={"/" + mode}>Play today’s {mode === "order" ? "Order" : "Classic"}</Link>
          <Link href={mode === "order" ? "/archive/order" : "/archive"}>Back to archive</Link>
        </div>
      </main>
    );
  }
  const props = { puzzleNumber, last: current - 1 };
  return mode === "classic" ? (
    <ClassicArchivePuzzleClient key={puzzleNumber} {...props} />
  ) : (
    <ArchiveOrderPuzzleClient key={puzzleNumber} {...props} />
  );
}
