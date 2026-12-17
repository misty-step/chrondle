"use client";

import { useMemo } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ShareSheet } from "@/components/ShareSheet";
import { Check } from "@/components/kit/icons";
import { ANIMATION_DURATIONS, msToSeconds } from "@/lib/animationConstants";
import { ReturnTomorrowCard } from "@/components/game/ReturnTomorrowCard";
import { TimelineReveal } from "@/components/order/TimelineReveal";
import { useCountdown } from "@/hooks/useCountdown";
import { placementResult } from "@/lib/order/placements";
import { DiscoveryNote } from "../atlas/DiscoveryNote";
import { PlacementResult } from "./PlacementResult";
import type { AttemptScore, OrderEvent, OrderAttempt } from "@/types/orderGameState";

interface OrderRevealProps {
  score: AttemptScore;
  attempts?: OrderAttempt[];
  puzzleNumber: number;
  date?: string;
  /** Whether this is an archive puzzle (hides countdown) */
  isArchive?: boolean;
  /** All events in the puzzle */
  events?: OrderEvent[];
  /** Event IDs in correct chronological order */
  correctOrder?: string[];
}

/**
 * Archival-style success messaging based on arrangement count.
 */
function getArchivalDisplay(attempts: number): {
  title: string;
  message: string;
} {
  if (attempts === 1) {
    return {
      title: "Perfectly Catalogued",
      message: "First attempt, correct order",
    };
  }
  if (attempts === 2) {
    return {
      title: "Expertly Curated",
      message: "Timeline established with precision",
    };
  }
  if (attempts <= 4) {
    return {
      title: "Successfully Archived",
      message: "Chronology confirmed",
    };
  }
  return {
    title: "Timeline Complete",
    message: "Events placed in historical order",
  };
}

export function OrderReveal(props: OrderRevealProps) {
  const result = props.attempts && props.events && placementResult(props.events, props.attempts);
  if (result && props.events)
    return (
      <PlacementResult
        date={props.date}
        result={result}
        events={props.events}
        puzzleNumber={props.puzzleNumber}
        isArchive={props.isArchive}
      />
    );
  return <ArrangementResult {...props} />;
}

function ArrangementResult({
  score,
  puzzleNumber,
  isArchive = false,
  date,
  events,
  correctOrder,
}: OrderRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  // Only show countdown for daily puzzles (not archive)
  const { timeString } = useCountdown();

  const archivalDisplay = useMemo(() => getArchivalDisplay(score.attempts), [score.attempts]);

  // Compute events in correct chronological order
  const sortedEvents = useMemo(() => {
    if (!events || !correctOrder) return [];
    return correctOrder
      .map((id) => events.find((e) => e.id === id))
      .filter((e): e is OrderEvent => e !== undefined);
  }, [events, correctOrder]);
  const attemptLabel = score.attempts === 1 ? "attempt" : "attempts";

  return (
    <div className="space-y-6">
      {/* Success Banner */}
      <motion.div
        className="border-feedback-success/30 bg-feedback-success/5 flex w-full items-center gap-4 rounded border-2 p-6"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
        animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        transition={{
          duration: msToSeconds(ANIMATION_DURATIONS.HINT_TRANSITION),
        }}
      >
        {/* Left side: Success message */}
        <div className="flex flex-1 flex-col items-start">
          <div className="text-feedback-success mb-1 text-xs font-medium tracking-wide uppercase">
            Puzzle №{puzzleNumber} · {score.attempts} {attemptLabel}
          </div>
          <div className="text-feedback-success text-2xl font-bold sm:text-3xl">
            {archivalDisplay.title}
          </div>
          <div className="text-feedback-success/80 mt-1 text-sm">{archivalDisplay.message}</div>
        </div>

        {/* Right side: Check icon */}
        <div className="border-feedback-success/30 bg-feedback-success/10 flex h-12 w-12 flex-shrink-0 items-center justify-center rounded border-2">
          <Check className="text-feedback-success h-6 w-6" aria-hidden="true" />
        </div>
      </motion.div>

      {/* Timeline Reveal - Show events in correct order with years */}
      {sortedEvents.length > 0 && <TimelineReveal events={sortedEvents} />}

      {events?.length && (
        <DiscoveryNote
          edition={{
            mode: "Order",
            number: puzzleNumber,
            date,
            archive: isArchive,
            stories: events.map(({ text, year }) => ({ text, year })),
          }}
        />
      )}
      <ShareSheet
        data={{
          mode: "Order",
          number: puzzleNumber,
          archive: isArchive,
          summary: score.attempts + " " + attemptLabel,
          detail: archivalDisplay.title,
        }}
      />
      {/* Countdown Card - only for daily puzzles */}
      {!isArchive && <ReturnTomorrowCard timeString={timeString} mode="order" />}
    </div>
  );
}
