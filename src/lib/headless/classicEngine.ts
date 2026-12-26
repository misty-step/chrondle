import { GAME_CONFIG } from "@/lib/constants";
import { formatYearStandard } from "@/lib/displayFormatting";
import { cardContent, classicCard } from "@/lib/scorecard";
import { getYearBounds } from "./validation";
import type {
  ClassicArchiveSummary,
  ClassicAttemptFeedback,
  ClassicFeedbackDirection,
  ClassicModeVariant,
  ClassicPuzzleMetadata,
  ClassicPuzzleRecord,
  ClassicSessionPayload,
  ClassicSessionState,
  ClassicTemporalHint,
  ClassicVerifiedOutcome,
} from "./types";

export class HeadlessGameError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "HeadlessGameError";
  }
}

export function getClassicClueLimit(puzzle: ClassicPuzzleRecord): number {
  return Math.max(1, Math.min(puzzle.events.length, GAME_CONFIG.MAX_GUESSES));
}

export function evaluateClassicGuessDirection(
  guessYear: number,
  targetYear: number,
): { direction: ClassicFeedbackDirection; temporalHint: ClassicTemporalHint; correct: boolean } {
  if (guessYear === targetYear) {
    return { direction: "exact", temporalHint: "exact", correct: true };
  }
  if (guessYear < targetYear) {
    return { direction: "higher", temporalHint: "later", correct: false };
  }
  return { direction: "lower", temporalHint: "earlier", correct: false };
}

/**
 * Spoiler-free public metadata for a Classic puzzle.
 * Never exposes targetYear, historicalContext, or clues beyond the first clue.
 */
export function projectClassicPuzzleMetadata(puzzle: ClassicPuzzleRecord): ClassicPuzzleMetadata {
  const totalClues = getClassicClueLimit(puzzle);
  return {
    puzzleId: puzzle.id,
    puzzleNumber: puzzle.puzzleNumber,
    date: puzzle.date,
    totalClues,
    initialClue: puzzle.events[0] ?? "",
    playCount: puzzle.playCount,
    avgGuesses: puzzle.avgGuesses,
    maxAttempts: GAME_CONFIG.MAX_GUESSES,
    yearBounds: getYearBounds(),
  };
}

/**
 * Spoiler-free summary for Classic archive listing.
 */
export function projectClassicArchiveItem(puzzle: ClassicPuzzleRecord): ClassicArchiveSummary {
  return {
    puzzleId: puzzle.id,
    puzzleNumber: puzzle.puzzleNumber,
    date: puzzle.date,
    totalClues: getClassicClueLimit(puzzle),
    playCount: puzzle.playCount,
    avgGuesses: puzzle.avgGuesses,
  };
}

export interface CreateClassicSessionOptions {
  variant?: ClassicModeVariant;
  maxAttempts?: number | null;
}

export function createClassicSession(
  puzzle: ClassicPuzzleRecord,
  options: CreateClassicSessionOptions = {},
  now: number = Date.now(),
): ClassicSessionPayload {
  const variant: ClassicModeVariant = options.variant ?? "classic";
  let maxAttempts: number | null;

  if (options.maxAttempts !== undefined) {
    if (options.maxAttempts === null) {
      maxAttempts = null;
    } else if (
      typeof options.maxAttempts === "number" &&
      Number.isSafeInteger(options.maxAttempts) &&
      options.maxAttempts >= 1 &&
      options.maxAttempts <= GAME_CONFIG.MAX_GUESSES
    ) {
      maxAttempts = options.maxAttempts;
    } else {
      throw new HeadlessGameError(
        400,
        "INVALID_MAX_ATTEMPTS",
        `maxAttempts must be null (unlimited) or an integer between 1 and ${GAME_CONFIG.MAX_GUESSES}.`,
      );
    }
  } else {
    maxAttempts = variant === "closer" ? null : GAME_CONFIG.MAX_GUESSES;
  }

  return {
    v: 1,
    mode: "classic",
    variant,
    puzzleId: puzzle.id,
    puzzleNumber: puzzle.puzzleNumber,
    date: puzzle.date,
    maxAttempts,
    cluesRevealed: 1,
    guesses: [],
    status: "in_progress",
    startedAt: now,
    completedAt: null,
  };
}

export function revealClassicHint(
  puzzle: ClassicPuzzleRecord,
  session: ClassicSessionPayload,
): { session: ClassicSessionPayload; revealedClue: string; clueNumber: number } {
  if (session.status !== "in_progress") {
    throw new HeadlessGameError(
      409,
      "GAME_ALREADY_COMPLETE",
      "Cannot reveal additional clues after the game has finished.",
    );
  }

  const totalClues = getClassicClueLimit(puzzle);
  if (session.cluesRevealed >= totalClues) {
    throw new HeadlessGameError(
      409,
      "ALL_CLUES_REVEALED",
      `All ${totalClues} clues have already been revealed for this puzzle.`,
      { revealed: session.cluesRevealed, total: totalClues },
    );
  }

  const nextCluesRevealed = session.cluesRevealed + 1;
  const nextSession: ClassicSessionPayload = {
    ...session,
    cluesRevealed: nextCluesRevealed,
  };

  return {
    session: nextSession,
    revealedClue: puzzle.events[nextCluesRevealed - 1] ?? "",
    clueNumber: nextCluesRevealed,
  };
}

export function submitClassicGuess(
  puzzle: ClassicPuzzleRecord,
  session: ClassicSessionPayload,
  guessYear: number,
  now: number = Date.now(),
): { session: ClassicSessionPayload; feedback: ClassicAttemptFeedback } {
  if (session.status !== "in_progress") {
    throw new HeadlessGameError(
      409,
      "GAME_ALREADY_COMPLETE",
      "This game is already complete. Start a new session to play again.",
      { status: session.status },
    );
  }

  if (session.guesses.some((entry) => entry.year === guessYear)) {
    throw new HeadlessGameError(
      409,
      "DUPLICATE_GUESS",
      `Year ${formatYearStandard(guessYear)} has already been guessed in this session.`,
      { year: guessYear, formattedYear: formatYearStandard(guessYear) },
    );
  }

  const evaluation = evaluateClassicGuessDirection(guessYear, puzzle.targetYear);
  const nextGuesses = [
    ...session.guesses,
    { year: guessYear, cluesUsed: session.cluesRevealed, at: now },
  ];

  let nextStatus: ClassicSessionPayload["status"] = "in_progress";
  let completedAt: number | null = null;

  if (evaluation.correct) {
    nextStatus = "won";
    completedAt = now;
  } else if (session.maxAttempts !== null && nextGuesses.length >= session.maxAttempts) {
    nextStatus = "lost";
    completedAt = now;
  }

  const nextSession: ClassicSessionPayload = {
    ...session,
    guesses: nextGuesses,
    status: nextStatus,
    completedAt,
  };

  const feedback: ClassicAttemptFeedback = {
    attemptNumber: nextGuesses.length,
    year: guessYear,
    formattedYear: formatYearStandard(guessYear),
    direction: evaluation.direction,
    temporalHint: evaluation.temporalHint,
    correct: evaluation.correct,
    cluesUsed: session.cluesRevealed,
  };

  return { session: nextSession, feedback };
}

function buildSpoilerFreeClassicShareText(
  puzzle: ClassicPuzzleRecord,
  session: ClassicSessionPayload,
): string {
  const counts = session.guesses.map((g) => g.cluesUsed);
  if (session.status === "won" && counts.length > 0) {
    return cardContent(classicCard(counts, puzzle.puzzleNumber)).copy;
  }

  const used = session.cluesRevealed;
  const total = session.guesses.length;
  const marks = counts.join(" ");
  return [
    `Chrondle Classic #${puzzle.puzzleNumber}`,
    `Missed in ${total} ${total === 1 ? "guess" : "guesses"} · ${used} ${used === 1 ? "clue" : "clues"}`,
    marks ? `Clues per guess\n${marks}` : "",
    `https://www.chrondle.app/archive/puzzle/${puzzle.puzzleNumber}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function buildVerifiedOutcome(
  puzzle: ClassicPuzzleRecord,
  session: ClassicSessionPayload,
): ClassicVerifiedOutcome {
  const totalClues = getClassicClueLimit(puzzle);
  return {
    verified: true,
    result: session.status === "won" ? "won" : "lost",
    targetYear: puzzle.targetYear,
    targetYearFormatted: formatYearStandard(puzzle.targetYear),
    era: puzzle.targetYear < 0 ? "BC" : "AD",
    attemptsUsed: session.guesses.length,
    cluesUsed: session.cluesRevealed,
    historicalContext: puzzle.historicalContext ?? null,
    allClues: puzzle.events.slice(0, totalClues),
    shareText: buildSpoilerFreeClassicShareText(puzzle, session),
    completedAt: session.completedAt ?? session.startedAt,
  };
}

/**
 * Projects full Classic session state.
 * Anti-spoiler guarantee: while status === "in_progress", outcome is null,
 * targetYear is never included anywhere, and only revealed clues are returned.
 */
export function projectClassicSessionState(
  puzzle: ClassicPuzzleRecord,
  session: ClassicSessionPayload,
): ClassicSessionState {
  const totalClues = getClassicClueLimit(puzzle);
  const clampedRevealed = Math.min(Math.max(1, session.cluesRevealed), totalClues);
  const isComplete = session.status !== "in_progress";
  const hasWon = session.status === "won";

  const attempts: ClassicAttemptFeedback[] = session.guesses.map((entry, idx) => {
    const evaluation = evaluateClassicGuessDirection(entry.year, puzzle.targetYear);
    return {
      attemptNumber: idx + 1,
      year: entry.year,
      formattedYear: formatYearStandard(entry.year),
      direction: evaluation.direction,
      temporalHint: evaluation.temporalHint,
      correct: evaluation.correct,
      cluesUsed: entry.cluesUsed,
    };
  });

  const remainingAttempts =
    session.maxAttempts === null ? null : Math.max(0, session.maxAttempts - attempts.length);

  return {
    mode: "classic",
    variant: session.variant,
    status: session.status,
    isComplete,
    hasWon,
    puzzle: {
      puzzleId: puzzle.id,
      puzzleNumber: puzzle.puzzleNumber,
      date: puzzle.date,
      totalClues,
      yearBounds: getYearBounds(),
    },
    clues: puzzle.events.slice(0, clampedRevealed),
    hints: {
      revealed: clampedRevealed,
      total: totalClues,
      remaining: Math.max(0, totalClues - clampedRevealed),
    },
    attempts,
    attemptsUsed: attempts.length,
    maxAttempts: session.maxAttempts,
    remainingAttempts,
    outcome: isComplete ? buildVerifiedOutcome(puzzle, session) : null,
  };
}
