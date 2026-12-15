"use client";

import { Wordmark } from "./Wordmark";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTodaysPuzzle } from "@/hooks/useTodaysPuzzle";
import { useTodaysOrderPuzzle } from "@/hooks/useTodaysOrderPuzzle";
import { useTodayModeStatus } from "@/hooks/useTodayModeStatus";
import { useAuthState } from "@/hooks/data/useAuthState";
import { draftKey, readDraft } from "@/lib/edition";
import { useHydrated } from "@/hooks/useClientSnapshot";
import { useCountdown } from "@/hooks/useCountdown";
import { useStreak } from "@/hooks/useStreak";
import { MODES, MODE_ORDER } from "@/lib/modes";
import { playSound } from "@/lib/sound/soundEngine";

const descriptions = {
  classic: "Read the clues. Bet on a single year or cover a span of time.",
  order: "Build a timeline, one story at a time. Each move is worth more.",
  table: "Gather friends to race each other or win together.",
};

function Ticket({
  mode,
  label,
  meta,
  action,
}: {
  mode: keyof typeof descriptions;
  label: string;
  meta: string;
  action: string;
}) {
  return (
    <>
      <span className="print" aria-hidden="true" />
      <span className="ticket-copy">
        <span className="imprint">
          <span>{meta}</span>
          <span>{mode === "table" ? "Parlor" : "Daily"}</span>
        </span>
        <strong>{label}</strong>
        <span>{descriptions[mode]}</span>
        <span className="ticket-action">
          {action}
          <span aria-hidden="true">→</span>
        </span>
      </span>
    </>
  );
}

export function GamesGallery() {
  const router = useRouter();
  const { puzzle: classic, localDate } = useTodaysPuzzle();
  const { puzzle: order } = useTodaysOrderPuzzle();
  const hydrated = useHydrated();
  const auth = useAuthState();
  const statuses = useTodayModeStatus();
  const { timeString } = useCountdown();
  const { streakData } = useStreak();
  const count = MODE_ORDER.filter((m) => statuses[m] === "done").length;
  return (
    <main className="edition">
      <header className="frontispiece">
        <h1 aria-label="Chrondle">
          <Wordmark />
        </h1>
        <p>
          A daily game of <em>history</em>
        </p>
      </header>
      <div className="edition-line imprint">
        <time dateTime={hydrated ? localDate : undefined}>
          {hydrated && localDate
            ? new Date(localDate + "T12:00:00").toLocaleDateString("en-US", {
                weekday: "short",
                day: "numeric",
                month: "long",
                year: "numeric",
              })
            : "Today's edition"}
        </time>
        <span>{count === 2 ? "✓ Both complete" : count + " / 2 complete"}</span>
      </div>
      <section aria-label="Choose a game" className="tickets">
        {MODE_ORDER.map((mode) => {
          const puzzle = mode === "classic" ? classic : order;
          const number = puzzle?.puzzleNumber;
          const key =
            hydrated && puzzle?.id && !auth.isLoading
              ? draftKey(mode, puzzle.id, auth.userId)
              : undefined;
          const started = key && (readDraft(key) || readDraft(key + ".clues"));
          const action = (started ? "Resume " : "Play ") + MODES[mode].label;
          const info = MODES[mode];
          const done = statuses[mode] === "done";
          return (
            <button
              key={mode}
              className={"ticket " + mode}
              onClick={() => {
                playSound("whoosh");
                router.push(info.route);
              }}
              aria-label={done ? "View " + info.label + " result" : action}
            >
              <Ticket
                mode={mode}
                label={info.label}
                meta={number ? "Puzzle #" + number : "Daily puzzle"}
                action={done ? "✓ View result" : action}
              />
            </button>
          );
        })}
        <Link className="ticket together" href="/table" onClick={() => playSound("whoosh")}>
          <Ticket mode="table" label="Table" meta="2–12 players" action="Host or join" />
        </Link>
      </section>
      <div className="edition-tail">
        <span>
          {streakData.currentStreak > 0
            ? streakData.currentStreak + " day Classic streak"
            : "New puzzles at midnight"}
        </span>
        <span className="imprint" translate="no">
          Next in {timeString}
        </span>
        <Link href="/archive">
          Browse the archive <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </main>
  );
}
