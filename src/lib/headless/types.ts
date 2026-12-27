import type { OrderEvent } from "@/types/orderGameState";

export const HEADLESS_API_VERSION = "1";

export type ClassicModeVariant = "classic" | "closer";

export type ClassicSessionStatus = "in_progress" | "won" | "lost";

export type ClassicFeedbackDirection = "higher" | "lower" | "exact";

export type ClassicTemporalHint = "later" | "earlier" | "exact";

export interface ClassicPuzzleRecord {
  id: string;
  puzzleNumber: number;
  date: string;
  targetYear: number;
  events: string[];
  playCount: number;
  avgGuesses: number;
  historicalContext?: string;
}

export interface OrderPuzzleRecord {
  id: string;
  puzzleNumber: number;
  date: string;
  seed: string;
  events: OrderEvent[];
}

export interface YearBounds {
  min: number;
  max: number;
  excludesZero: true;
}

export interface ClassicPuzzleMetadata {
  puzzleId: string;
  puzzleNumber: number;
  date: string;
  totalClues: number;
  initialClue: string;
  playCount: number;
  avgGuesses: number;
  maxAttempts: number;
  yearBounds: YearBounds;
}

export interface ClassicArchiveSummary {
  puzzleId: string;
  puzzleNumber: number;
  date: string;
  totalClues: number;
  playCount: number;
  avgGuesses: number;
}

export interface ClassicGuessRecord {
  year: number;
  cluesUsed: number;
  at: number;
}

export interface ClassicSessionPayload {
  v: 1;
  mode: "classic";
  localDate?: string;
  variant: ClassicModeVariant;
  puzzleId: string;
  puzzleNumber: number;
  date: string;
  maxAttempts: number | null;
  cluesRevealed: number;
  guesses: ClassicGuessRecord[];
  status: ClassicSessionStatus;
  startedAt: number;
  completedAt: number | null;
}

export interface ClassicAttemptFeedback {
  attemptNumber: number;
  year: number;
  formattedYear: string;
  direction: ClassicFeedbackDirection;
  temporalHint: ClassicTemporalHint;
  correct: boolean;
  cluesUsed: number;
}

export interface ClassicVerifiedOutcome {
  verified: true;
  result: "won" | "lost";
  targetYear: number;
  targetYearFormatted: string;
  era: "BC" | "AD";
  attemptsUsed: number;
  cluesUsed: number;
  historicalContext: string | null;
  allClues: string[];
  shareText: string;
  completedAt: number;
}

export interface ClassicSessionState {
  mode: "classic";
  variant: ClassicModeVariant;
  status: ClassicSessionStatus;
  isComplete: boolean;
  hasWon: boolean;
  puzzle: {
    puzzleId: string;
    puzzleNumber: number;
    date: string;
    totalClues: number;
    yearBounds: YearBounds;
  };
  clues: string[];
  hints: {
    revealed: number;
    total: number;
    remaining: number;
  };
  attempts: ClassicAttemptFeedback[];
  attemptsUsed: number;
  maxAttempts: number | null;
  remainingAttempts: number | null;
  outcome: ClassicVerifiedOutcome | null;
}

export interface OrderAnchorEvent {
  id: string;
  text: string;
  year: number;
  formattedYear: string;
}

export interface OrderUnplacedEvent {
  id: string;
  text: string;
}

export interface OrderPuzzleMetadata {
  puzzleId: string;
  puzzleNumber: number;
  date: string;
  totalEvents: number;
  totalRounds: number;
  anchor: OrderAnchorEvent;
}

export interface OrderArchiveSummary {
  puzzleId: string;
  puzzleNumber: number;
  date: string;
  totalEvents: number;
  totalRounds: number;
}

export interface OrderMoveRecord {
  slot: number;
  timestamp: number;
}

export interface OrderSessionPayload {
  v: 1;
  mode: "order";
  localDate?: string;
  puzzleId: string;
  puzzleNumber: number;
  date: string;
  moves: OrderMoveRecord[];
  status: "in_progress" | "completed";
  startedAt: number;
  completedAt: number | null;
}

export interface OrderPlacementHistoryItem {
  round: number;
  eventId: string;
  text: string;
  year: number;
  formattedYear: string;
  chosenSlot: number;
  correctSlot: number;
  correct: boolean;
  points: 0 | 1;
}

export interface OrderVerifiedOutcome {
  verified: true;
  score: number;
  maxScore: number;
  points: number[];
  timeline: OrderAnchorEvent[];
  shareText: string;
  completedAt: number;
}

export interface OrderSessionState {
  mode: "order";
  status: "in_progress" | "completed";
  isComplete: boolean;
  puzzle: {
    puzzleId: string;
    puzzleNumber: number;
    date: string;
    totalEvents: number;
    totalRounds: number;
  };
  round: number;
  roundsCompleted: number;
  remainingRounds: number;
  score: number;
  maxScore: number;
  timeline: OrderAnchorEvent[];
  currentCard: OrderUnplacedEvent | null;
  validSlots: number[];
  history: OrderPlacementHistoryItem[];
  outcome: OrderVerifiedOutcome | null;
}

export interface PlayerStatsSnapshot {
  currentStreak: number;
  longestStreak: number;
  totalPlays: number;
  perfectGames: number;
  completionRate: number;
  hasArchiveAccess: boolean;
  completedClassicCount: number;
  completedOrderCount: number;
}

export interface HeadlessErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}
