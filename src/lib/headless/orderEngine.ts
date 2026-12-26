import { formatYearStandard } from "@/lib/displayFormatting";
import { arrangements, award, chronological, tally } from "@/lib/order/placements";
import { generateOrderShareText } from "@/lib/sharing/order";
import { HeadlessGameError } from "./classicEngine";
import type {
  OrderAnchorEvent,
  OrderArchiveSummary,
  OrderPlacementHistoryItem,
  OrderPuzzleMetadata,
  OrderPuzzleRecord,
  OrderSessionPayload,
  OrderSessionState,
  OrderVerifiedOutcome,
} from "./types";

function toAnchorEvent(event: { id: string; text: string; year: number }): OrderAnchorEvent {
  return {
    id: event.id,
    text: event.text,
    year: event.year,
    formattedYear: formatYearStandard(event.year),
  };
}

/**
 * Spoiler-free public metadata for an Order puzzle.
 * Exposes ONLY the initial anchor event (whose year anchors the timeline);
 * unplaced event texts and years are never exposed here.
 */
export function projectOrderPuzzleMetadata(puzzle: OrderPuzzleRecord): OrderPuzzleMetadata {
  const anchor = puzzle.events[0];
  if (!anchor) {
    throw new HeadlessGameError(500, "INVALID_PUZZLE", "Order puzzle has no events.");
  }

  return {
    puzzleId: puzzle.id,
    puzzleNumber: puzzle.puzzleNumber,
    date: puzzle.date,
    totalEvents: puzzle.events.length,
    totalRounds: Math.max(0, puzzle.events.length - 1),
    anchor: toAnchorEvent(anchor),
  };
}

/**
 * Spoiler-free summary for Order archive listing.
 */
export function projectOrderArchiveItem(puzzle: OrderPuzzleRecord): OrderArchiveSummary {
  return {
    puzzleId: puzzle.id,
    puzzleNumber: puzzle.puzzleNumber,
    date: puzzle.date,
    totalEvents: puzzle.events.length,
    totalRounds: Math.max(0, puzzle.events.length - 1),
  };
}

export function createOrderSession(
  puzzle: OrderPuzzleRecord,
  now: number = Date.now(),
): OrderSessionPayload {
  if (puzzle.events.length < 2) {
    throw new HeadlessGameError(
      500,
      "INVALID_PUZZLE",
      "Order puzzle requires at least two events.",
    );
  }

  return {
    v: 1,
    mode: "order",
    puzzleId: puzzle.id,
    puzzleNumber: puzzle.puzzleNumber,
    date: puzzle.date,
    moves: [],
    status: "in_progress",
    startedAt: now,
    completedAt: null,
  };
}

function buildPlacementHistory(
  puzzle: OrderPuzzleRecord,
  moves: OrderSessionPayload["moves"],
): OrderPlacementHistoryItem[] {
  return moves.map((move, idx) => {
    const round = idx + 1;
    const card = puzzle.events[round];
    const points = award(puzzle.events, round, move.slot) as 0 | 1;
    const timelineAfter = chronological(puzzle.events.slice(0, round + 1));
    const correctSlot = timelineAfter.findIndex((entry) => entry.id === card.id);
    return {
      round,
      eventId: card.id,
      text: card.text,
      year: card.year,
      formattedYear: formatYearStandard(card.year),
      chosenSlot: move.slot,
      correctSlot,
      correct: points === 1,
      points,
    };
  });
}

export function submitOrderPlacement(
  puzzle: OrderPuzzleRecord,
  session: OrderSessionPayload,
  slot: number,
  now: number = Date.now(),
): { session: OrderSessionPayload; feedback: OrderPlacementHistoryItem } {
  if (session.status !== "in_progress") {
    throw new HeadlessGameError(
      409,
      "GAME_ALREADY_COMPLETE",
      "This Order game is already complete. Start a new session to play again.",
    );
  }

  const totalRounds = puzzle.events.length - 1;
  const round = session.moves.length + 1;
  const maxSlot = round;

  if (typeof slot !== "number" || !Number.isSafeInteger(slot) || slot < 0 || slot > maxSlot) {
    throw new HeadlessGameError(
      400,
      "INVALID_SLOT",
      `Slot must be an integer between 0 and ${maxSlot} for round ${round}.`,
      { minSlot: 0, maxSlot, round },
    );
  }

  const nextMoves = [...session.moves, { slot, timestamp: now }];
  const completed = nextMoves.length >= totalRounds;
  const nextSession: OrderSessionPayload = {
    ...session,
    moves: nextMoves,
    status: completed ? "completed" : "in_progress",
    completedAt: completed ? now : null,
  };

  const history = buildPlacementHistory(puzzle, nextMoves);
  const feedback = history[history.length - 1];

  return { session: nextSession, feedback };
}

function buildOrderOutcome(
  puzzle: OrderPuzzleRecord,
  session: OrderSessionPayload,
): OrderVerifiedOutcome {
  const { points, score, max } = tally(puzzle.events, session.moves);
  const attempts = arrangements(puzzle.events, session.moves);
  const shareText = generateOrderShareText({
    puzzleNumber: puzzle.puzzleNumber,
    score: { attempts: attempts.length },
    attempts,
    url: `https://www.chrondle.app/archive/order/${puzzle.puzzleNumber}`,
  });

  return {
    verified: true,
    score,
    maxScore: max,
    points,
    timeline: chronological(puzzle.events).map(toAnchorEvent),
    shareText,
    completedAt: session.completedAt ?? session.startedAt,
  };
}

/**
 * Projects full Order session state.
 * Anti-spoiler guarantee: only the anchor card and already-placed cards expose their years.
 * The active card exposes only `{ id, text }`, and undealt cards are never exposed.
 */
export function projectOrderSessionState(
  puzzle: OrderPuzzleRecord,
  session: OrderSessionPayload,
): OrderSessionState {
  const totalRounds = puzzle.events.length - 1;
  const roundsCompleted = Math.min(session.moves.length, totalRounds);
  const isComplete = session.status === "completed" || roundsCompleted >= totalRounds;

  const placedEvents = chronological(puzzle.events.slice(0, roundsCompleted + 1)).map(
    toAnchorEvent,
  );
  const { score, max } = tally(puzzle.events, session.moves);
  const history = buildPlacementHistory(puzzle, session.moves);

  const nextCardRaw = isComplete ? null : (puzzle.events[roundsCompleted + 1] ?? null);
  const currentCard = nextCardRaw ? { id: nextCardRaw.id, text: nextCardRaw.text } : null;
  const validSlots = isComplete
    ? []
    : Array.from({ length: placedEvents.length + 1 }, (_, idx) => idx);

  return {
    mode: "order",
    status: isComplete ? "completed" : "in_progress",
    isComplete,
    puzzle: {
      puzzleId: puzzle.id,
      puzzleNumber: puzzle.puzzleNumber,
      date: puzzle.date,
      totalEvents: puzzle.events.length,
      totalRounds,
    },
    round: isComplete ? totalRounds : roundsCompleted + 1,
    roundsCompleted,
    remainingRounds: Math.max(0, totalRounds - roundsCompleted),
    score,
    maxScore: max,
    timeline: placedEvents,
    currentCard,
    validSlots,
    history,
    outcome: isComplete ? buildOrderOutcome(puzzle, session) : null,
  };
}
