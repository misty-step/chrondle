"use client";

/**
 * ArchiveGrid - Client Component for Timezone-Aware Archive Display
 *
 * Deep Module: Hides local date filtering complexity behind simple props.
 *
 * This component filters archive puzzles based on the user's local date,
 * ensuring users don't see puzzles for future dates (from their timezone's
 * perspective). The server passes all puzzles; this component filters.
 */

import Link from "next/link";
import { readLocalGameState } from "@/lib/gameDataStore";
import { readSession } from "@/hooks/lib/orderSessionHelpers";
import type { Id } from "convex/_generated/dataModel";
import { draftKey, readDraft } from "@/lib/edition";
import { useState } from "react";
import { getLocalDateString } from "@/lib/time/dailyDate";
import { formatDate } from "@/lib/displayFormatting";
import { useClientSnapshot } from "@/hooks/useClientSnapshot";

interface PuzzleData {
  id?: string;
  puzzleNumber: number;
  date?: string;
  firstHint: string;
  isCompleted: boolean;
}

interface ArchiveGridProps {
  guest?: boolean;
  puzzles: PuzzleData[];
  /** Base path for puzzle links. Default: "/archive/puzzle" for Classic */
  linkPrefix?: string;
  /** Visual mode for accent tokens. Default: "classic" */
  mode?: "classic" | "order";
}

export function ArchiveGrid({
  puzzles,
  guest = false,
  linkPrefix = "/archive/puzzle",
  mode = "classic",
}: ArchiveGridProps) {
  const [unplayed, filter] = useState(false);
  const localDate = useClientSnapshot(getLocalDateString, () => "");
  const visiblePuzzles =
    localDate === ""
      ? null
      : puzzles.filter((p) => {
          if (!p.date) return true;
          return p.date < localDate;
        });

  // Gate rendering until client-side filtering is complete
  if (visiblePuzzles === null) {
    return null;
  }

  const rows = visiblePuzzles.map((puzzle) => {
    if (!guest || !puzzle.id) return { ...puzzle, started: false };
    const key = draftKey(mode, puzzle.id, null);
    const done =
      mode === "order"
        ? readSession(puzzle.id as Id<"orderPuzzles">, [])?.completedAt != null
        : readLocalGameState(puzzle.id)?.isComplete;
    return {
      ...puzzle,
      isCompleted: Boolean(done),
      started: Boolean(readDraft(key) || readDraft(key + ".clues") || readDraft(key + ".closer")),
    };
  });
  const editions = unplayed ? rows.filter((p) => !p.isCompleted) : rows;
  return (
    <>
      <div className="archive-filter">
        <input
          id="archive-unplayed"
          type="checkbox"
          checked={unplayed}
          onChange={(e) => filter(e.target.checked)}
        />
        <label htmlFor="archive-unplayed">Hide completed puzzles on this page</label>
      </div>
      <div className={"archive-list " + mode}>
        {editions.map((puzzle) => (
          <Link
            key={puzzle.puzzleNumber}
            href={linkPrefix + "/" + puzzle.puzzleNumber}
            prefetch={false}
          >
            <span>
              <b>{puzzle.puzzleNumber}</b>
              {puzzle.date && <time dateTime={puzzle.date}>{formatDate(puzzle.date)}</time>}
            </span>
            <p>{puzzle.firstHint}</p>
            <span className="imprint">
              {puzzle.isCompleted ? "✓ Review" : puzzle.started ? "Resume" : "Play"}
            </span>
          </Link>
        ))}
        {!editions.length && unplayed && <p>You’ve finished this page.</p>}
      </div>
    </>
  );
}
