import { getServerSession } from "@/lib/auth/server";
import { authenticateConvexClient } from "@/lib/convexAuth";
import { api, getConvexClient } from "@/lib/convexServer";
import { arrangements, type Placement } from "@/lib/order/placements";
import { getCorrectOrder } from "@/lib/order/attemptScoring";
import type { OrderEvent } from "@/types/orderGameState";
import { HeadlessGameError } from "./classicEngine";
import type { ClassicPuzzleRecord, OrderPuzzleRecord, PlayerStatsSnapshot } from "./types";

export interface ArchivePageResult<T> {
  puzzles: T[];
  totalPages: number;
  currentPage: number;
  totalCount: number;
}

export interface PlayerProfileResult {
  authenticated: boolean;
  user: {
    id: string;
    name: string;
    email: string | null;
    role: string;
  } | null;
  stats: PlayerStatsSnapshot | null;
}

export interface PersistResult {
  persisted: boolean;
  reason?: string;
  stats?: PlayerStatsSnapshot | null;
}

export interface HeadlessStore {
  getClassicPuzzleByDate(date: string): Promise<ClassicPuzzleRecord | null>;
  getClassicPuzzleByNumber(puzzleNumber: number): Promise<ClassicPuzzleRecord | null>;
  listClassicArchive(params: {
    page: number;
    pageSize: number;
    maxDate?: string;
  }): Promise<ArchivePageResult<ClassicPuzzleRecord>>;
  getOrderPuzzleByDate(date: string): Promise<OrderPuzzleRecord | null>;
  getOrderPuzzleByNumber(puzzleNumber: number): Promise<OrderPuzzleRecord | null>;
  listOrderArchive(params: {
    page: number;
    pageSize: number;
    maxDate?: string;
  }): Promise<ArchivePageResult<OrderPuzzleRecord>>;
  getPlayerProfile(requestHeaders: Headers): Promise<PlayerProfileResult>;
  persistClassicCompletion(
    requestHeaders: Headers,
    input: {
      puzzle: ClassicPuzzleRecord;
      localDate?: string;
      guesses: number[];
      won: boolean;
      cluesUsed: number;
    },
  ): Promise<PersistResult>;
  persistOrderCompletion(
    requestHeaders: Headers,
    input: {
      puzzle: OrderPuzzleRecord;
      localDate?: string;
      moves: Placement[];
    },
  ): Promise<PersistResult>;
}

interface RawClassicDoc {
  _id: string;
  puzzleNumber: number;
  date: string;
  targetYear: number;
  events: string[];
  playCount?: number;
  avgGuesses?: number;
  historicalContext?: string;
}

interface RawOrderDoc {
  _id: string;
  puzzleNumber: number;
  date: string;
  seed?: string;
  events: OrderEvent[];
}

function normalizeClassicDoc(doc: RawClassicDoc | null | undefined): ClassicPuzzleRecord | null {
  if (!doc) return null;
  return {
    id: doc._id,
    puzzleNumber: doc.puzzleNumber,
    date: doc.date,
    targetYear: doc.targetYear,
    events: Array.isArray(doc.events) ? doc.events : [],
    playCount: typeof doc.playCount === "number" ? doc.playCount : 0,
    avgGuesses: typeof doc.avgGuesses === "number" ? doc.avgGuesses : 0,
    historicalContext: doc.historicalContext,
  };
}

function normalizeOrderDoc(doc: RawOrderDoc | null | undefined): OrderPuzzleRecord | null {
  if (!doc) return null;
  return {
    id: doc._id,
    puzzleNumber: doc.puzzleNumber,
    date: doc.date,
    seed: doc.seed ?? "",
    events: Array.isArray(doc.events)
      ? doc.events.map((event) => ({
          id: event.id,
          year: event.year,
          text: event.text,
        }))
      : [],
  };
}

function requireClient() {
  const client = getConvexClient();
  if (!client) {
    throw new HeadlessGameError(
      503,
      "BACKEND_UNAVAILABLE",
      "Puzzle backend is not configured in this environment.",
    );
  }
  return client;
}

async function readAuthenticatedStats(
  requestHeaders: Headers,
): Promise<PlayerStatsSnapshot | null> {
  const client = getConvexClient();
  if (!client) return null;

  await authenticateConvexClient(client, requestHeaders);
  const [userStats, archiveAccess] = await Promise.all([
    client.query(api.users.getUserStats, {}),
    client.query(api.users.hasArchiveAccess, {}),
  ]);

  if (!userStats?._id) {
    return null;
  }

  const [completedClassic, completedOrder] = await Promise.all([
    client.query(api.puzzles.getUserCompletedPuzzles, { userId: userStats._id }),
    client.query(api.orderPlays.getUserCompletedOrderPlays, { userId: userStats._id }),
  ]);

  return {
    currentStreak: typeof userStats.currentStreak === "number" ? userStats.currentStreak : 0,
    longestStreak: typeof userStats.longestStreak === "number" ? userStats.longestStreak : 0,
    totalPlays: typeof userStats.totalPlays === "number" ? userStats.totalPlays : 0,
    perfectGames: typeof userStats.perfectGames === "number" ? userStats.perfectGames : 0,
    completionRate: typeof userStats.completionRate === "number" ? userStats.completionRate : 0,
    hasArchiveAccess: Boolean(archiveAccess),
    completedClassicCount: Array.isArray(completedClassic) ? completedClassic.length : 0,
    completedOrderCount: Array.isArray(completedOrder) ? completedOrder.length : 0,
  };
}

const defaultConvexStore: HeadlessStore = {
  async getClassicPuzzleByDate(date) {
    const client = requireClient();
    try {
      const doc = (await client.query(api.puzzles.getPuzzleByDate, {
        date,
      })) as RawClassicDoc | null;
      return normalizeClassicDoc(doc);
    } catch {
      throw new HeadlessGameError(503, "BACKEND_UNAVAILABLE", "Failed to fetch Classic puzzle.");
    }
  },

  async getClassicPuzzleByNumber(puzzleNumber) {
    const client = requireClient();
    try {
      const doc = (await client.query(api.puzzles.getPuzzleByNumber, {
        puzzleNumber,
      })) as RawClassicDoc | null;
      return normalizeClassicDoc(doc);
    } catch {
      throw new HeadlessGameError(503, "BACKEND_UNAVAILABLE", "Failed to fetch Classic puzzle.");
    }
  },

  async listClassicArchive({ page, pageSize, maxDate }) {
    const client = requireClient();
    try {
      const result = (await client.query(api.puzzles.getArchivePuzzles, {
        page,
        pageSize,
        ...(maxDate ? { maxDate } : {}),
      })) as ArchivePageResult<RawClassicDoc>;
      return {
        puzzles: result.puzzles
          .map((doc) => normalizeClassicDoc(doc))
          .filter((item): item is ClassicPuzzleRecord => item !== null),
        totalPages: result.totalPages,
        currentPage: result.currentPage,
        totalCount: result.totalCount,
      };
    } catch {
      throw new HeadlessGameError(
        503,
        "BACKEND_UNAVAILABLE",
        "Failed to list Classic archive puzzles.",
      );
    }
  },

  async getOrderPuzzleByDate(date) {
    const client = requireClient();
    try {
      const doc = (await client.query(api.orderPuzzles.getOrderPuzzleByDate, {
        date,
      })) as RawOrderDoc | null;
      return normalizeOrderDoc(doc);
    } catch {
      throw new HeadlessGameError(503, "BACKEND_UNAVAILABLE", "Failed to fetch Order puzzle.");
    }
  },

  async getOrderPuzzleByNumber(puzzleNumber) {
    const client = requireClient();
    try {
      const doc = (await client.query(api.orderPuzzles.getOrderPuzzleByNumber, {
        puzzleNumber,
      })) as RawOrderDoc | null;
      return normalizeOrderDoc(doc);
    } catch {
      throw new HeadlessGameError(503, "BACKEND_UNAVAILABLE", "Failed to fetch Order puzzle.");
    }
  },

  async listOrderArchive({ page, pageSize, maxDate }) {
    const client = requireClient();
    try {
      const result = (await client.query(api.orderPuzzles.getArchiveOrderPuzzles, {
        page,
        pageSize,
        ...(maxDate ? { maxDate } : {}),
      })) as ArchivePageResult<RawOrderDoc>;
      return {
        puzzles: result.puzzles
          .map((doc) => normalizeOrderDoc(doc))
          .filter((item): item is OrderPuzzleRecord => item !== null),
        totalPages: result.totalPages,
        currentPage: result.currentPage,
        totalCount: result.totalCount,
      };
    } catch {
      throw new HeadlessGameError(
        503,
        "BACKEND_UNAVAILABLE",
        "Failed to list Order archive puzzles.",
      );
    }
  },

  async getPlayerProfile(requestHeaders) {
    const session = await getServerSession(requestHeaders);
    if (!session) {
      return { authenticated: false, user: null, stats: null };
    }

    let stats: PlayerStatsSnapshot | null = null;
    try {
      stats = await readAuthenticatedStats(requestHeaders);
    } catch {
      stats = null;
    }

    return {
      authenticated: true,
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.displayEmail,
        role: session.user.role,
      },
      stats,
    };
  },

  async persistClassicCompletion(requestHeaders, { puzzle, localDate, guesses, won, cluesUsed }) {
    const session = await getServerSession(requestHeaders);
    if (!session) {
      return { persisted: false, reason: "anonymous" };
    }

    const client = getConvexClient();
    if (!client) {
      return { persisted: false, reason: "backend_unavailable" };
    }

    try {
      await authenticateConvexClient(client, requestHeaders);
      let user = await client.query(api.users.getCurrentUser, {});
      if (!user) {
        user = await client.mutation(api.users.getOrCreateCurrentUser, {});
      }
      if (!user?._id) {
        return { persisted: false, reason: "user_not_found" };
      }

      const existingPlay = (await client.query(api.puzzles.getUserPlay, {
        userId: user._id,
        puzzleId: puzzle.id,
      })) as { completedAt?: number; ranges?: unknown[] } | null;

      if (existingPlay?.completedAt) {
        const stats = await readAuthenticatedStats(requestHeaders);
        return { persisted: false, reason: "already_recorded", stats };
      }

      const existingAttempts = Array.isArray(existingPlay?.ranges) ? existingPlay.ranges.length : 0;
      const remainingSlots = Math.max(0, 6 - existingAttempts);
      if (remainingSlots === 0) {
        const stats = await readAuthenticatedStats(requestHeaders);
        return { persisted: false, reason: "already_recorded", stats };
      }

      const clampedHints = Math.max(0, Math.min(6, Math.max(0, cluesUsed - 1)));
      const misses = guesses.filter((year) => year !== puzzle.targetYear);
      const guessesToPersist = won
        ? [...misses.slice(0, Math.max(0, remainingSlots - 1)), puzzle.targetYear]
        : misses.slice(0, remainingSlots);

      for (let i = 0; i < guessesToPersist.length; i += 1) {
        const guessYear = guessesToPersist[i];
        const isLast = i === guessesToPersist.length - 1;
        await client.mutation(api.puzzles.submitRange, {
          ...(localDate && { localDate }),
          puzzleId: puzzle.id,
          start: guessYear,
          end: guessYear,
          hintsUsed: isLast ? clampedHints : 0,
          ...(isLast && guesses.length >= 1 && { guessCount: guesses.length }),
          // A signed session can run out of attempts before the default six.
          ...(isLast && !won && { attemptsExhausted: true }),
        });
      }

      const stats = await readAuthenticatedStats(requestHeaders);
      return { persisted: true, stats };
    } catch {
      return { persisted: false, reason: "already_recorded_or_unavailable" };
    }
  },

  async persistOrderCompletion(requestHeaders, { puzzle, localDate, moves }) {
    const session = await getServerSession(requestHeaders);
    if (!session) {
      return { persisted: false, reason: "anonymous" };
    }

    const client = getConvexClient();
    if (!client) {
      return { persisted: false, reason: "backend_unavailable" };
    }

    try {
      await authenticateConvexClient(client, requestHeaders);
      let user = await client.query(api.users.getCurrentUser, {});
      if (!user) {
        user = await client.mutation(api.users.getOrCreateCurrentUser, {});
      }
      if (!user?._id) {
        return { persisted: false, reason: "user_not_found" };
      }

      const computedAttempts = arrangements(puzzle.events, moves);
      await client.mutation(api.orderPuzzles.submitOrderPlay, {
        ...(localDate && { localDate }),
        puzzleId: puzzle.id,
        userId: user._id,
        ordering: getCorrectOrder(puzzle.events),
        attempts: computedAttempts,
        score: { attempts: computedAttempts.length },
      });

      const stats = await readAuthenticatedStats(requestHeaders);
      return { persisted: true, stats };
    } catch {
      return { persisted: false, reason: "already_recorded_or_unavailable" };
    }
  },
};

let overrideStore: HeadlessStore | null = null;

export function getHeadlessStore(): HeadlessStore {
  return overrideStore ?? defaultConvexStore;
}

export function setHeadlessStoreForTesting(store: HeadlessStore | null): void {
  overrideStore = store;
}
