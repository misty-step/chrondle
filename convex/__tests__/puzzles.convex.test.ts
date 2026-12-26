import { convexTest } from "convex-test";
import { anyApi } from "convex/server";
import { describe, it, expect } from "vitest";
import schema from "../schema";
import { modules } from "../test.setup";
import type { Id } from "../_generated/dataModel";

// Type assertion for path-based API access (works at runtime, not type-checked)

const apiRef = anyApi as any;
const api = apiRef;
const puzzlesQueries = apiRef["puzzles/queries"];

const puzzlesMutations = apiRef["puzzles/mutations"];

/**
 * Puzzle Query Tests using convex-test
 *
 * Tests the puzzle retrieval queries with a mock database.
 * Pattern: Seed data → Execute query → Assert results
 */

describe("puzzles/queries", () => {
  describe("getDailyPuzzle", () => {
    it("returns puzzle for today's date", async () => {
      const t = convexTest(schema, modules);
      const today = new Date().toISOString().slice(0, 10);

      // Seed today's puzzle
      await t.run(async (ctx) => {
        await ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date: today,
          targetYear: 1969,
          events: [
            "Moon landing",
            "Woodstock",
            "Abbey Road",
            "ARPANET",
            "Concorde",
            "Sesame Street",
          ],
          playCount: 100,
          avgGuesses: 3.5,
          updatedAt: Date.now(),
        });
      });

      const puzzle = await t.query(api.puzzles.getDailyPuzzle, {});

      expect(puzzle).not.toBeNull();
      expect(puzzle?.targetYear).toBe(1969);
      expect(puzzle?.puzzleNumber).toBe(1);
    });

    it("returns null when no puzzle for today", async () => {
      const t = convexTest(schema, modules);

      // Seed a puzzle for a different date
      await t.run(async (ctx) => {
        await ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date: "2020-01-01",
          targetYear: 1945,
          events: ["Event 1", "Event 2", "Event 3", "Event 4", "Event 5", "Event 6"],
          playCount: 50,
          avgGuesses: 2.0,
          updatedAt: Date.now(),
        });
      });

      const puzzle = await t.query(api.puzzles.getDailyPuzzle, {});

      expect(puzzle).toBeNull();
    });
  });

  describe("getPuzzleByNumber", () => {
    it("returns puzzle by sequential number", async () => {
      const t = convexTest(schema, modules);

      await t.run(async (ctx) => {
        await ctx.db.insert("puzzles", {
          puzzleNumber: 42,
          date: "2024-03-15",
          targetYear: 1776,
          events: ["Declaration signed", "Event 2", "Event 3", "Event 4", "Event 5", "Event 6"],
          playCount: 200,
          avgGuesses: 4.0,
          updatedAt: Date.now(),
        });
      });

      const puzzle = await t.query(api.puzzles.getPuzzleByNumber, {
        puzzleNumber: 42,
      });

      expect(puzzle).not.toBeNull();
      expect(puzzle?.targetYear).toBe(1776);
      expect(puzzle?.date).toBe("2024-03-15");
    });

    it("returns null for non-existent puzzle number", async () => {
      const t = convexTest(schema, modules);

      const puzzle = await t.query(api.puzzles.getPuzzleByNumber, {
        puzzleNumber: 999,
      });

      expect(puzzle).toBeNull();
    });
  });

  describe("getPuzzleById", () => {
    it("returns puzzle by Convex ID", async () => {
      const t = convexTest(schema, modules);

      let puzzleId: Id<"puzzles">;
      await t.run(async (ctx) => {
        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date: "2024-01-01",
          targetYear: 2000,
          events: ["Y2K", "Event 2", "Event 3", "Event 4", "Event 5", "Event 6"],
          playCount: 500,
          avgGuesses: 2.5,
          updatedAt: Date.now(),
        });
      });

      const puzzle = await t.query(api.puzzles.getPuzzleById, {
        puzzleId: puzzleId!,
      });

      expect(puzzle).not.toBeNull();
      expect(puzzle?.targetYear).toBe(2000);
    });
  });

  describe("getArchivePuzzles", () => {
    it("returns paginated puzzles sorted by number (newest first)", async () => {
      const t = convexTest(schema, modules);

      // Seed 5 puzzles
      await t.run(async (ctx) => {
        for (let i = 1; i <= 5; i++) {
          await ctx.db.insert("puzzles", {
            puzzleNumber: i,
            date: `2024-01-0${i}`,
            targetYear: 1900 + i * 10,
            events: ["E1", "E2", "E3", "E4", "E5", "E6"],
            playCount: i * 10,
            avgGuesses: 3.0,
            updatedAt: Date.now(),
          });
        }
      });

      const result = await t.query(api.puzzles.getArchivePuzzles, {
        page: 1,
        pageSize: 2,
      });

      expect(result.totalCount).toBe(5);
      expect(result.totalPages).toBe(3);
      expect(result.currentPage).toBe(1);
      expect(result.puzzles).toHaveLength(2);
    });

    it("returns empty array for page beyond range", async () => {
      const t = convexTest(schema, modules);

      await t.run(async (ctx) => {
        await ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date: "2024-01-01",
          targetYear: 1950,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 10,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
      });

      const result = await t.query(api.puzzles.getArchivePuzzles, {
        page: 10,
        pageSize: 10,
      });

      expect(result.puzzles).toHaveLength(0);
      expect(result.totalCount).toBe(1);
    });

    it("filters out puzzles after maxDate when provided", async () => {
      const t = convexTest(schema, modules);

      // Seed puzzles for Dec 23, 24, 25
      await t.run(async (ctx) => {
        await ctx.db.insert("puzzles", {
          puzzleNumber: 133,
          date: "2025-12-23",
          targetYear: 1800,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 10,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
        await ctx.db.insert("puzzles", {
          puzzleNumber: 134,
          date: "2025-12-24",
          targetYear: 1900,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 10,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
        await ctx.db.insert("puzzles", {
          puzzleNumber: 135,
          date: "2025-12-25",
          targetYear: 2000,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 10,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
      });

      // Query with maxDate = Dec 24 (should exclude Dec 25)
      const result = await t.query(api.puzzles.getArchivePuzzles, {
        page: 1,
        pageSize: 10,
        maxDate: "2025-12-24",
      });

      expect(result.totalCount).toBe(2); // Only Dec 23 and Dec 24
      expect(result.puzzles).toHaveLength(2);
      expect(result.puzzles.map((p: { puzzleNumber: number }) => p.puzzleNumber)).toEqual([
        134, 133,
      ]);
    });

    it("returns all puzzles when maxDate is not provided (backward compat)", async () => {
      const t = convexTest(schema, modules);

      await t.run(async (ctx) => {
        await ctx.db.insert("puzzles", {
          puzzleNumber: 134,
          date: "2025-12-24",
          targetYear: 1900,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 10,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
        await ctx.db.insert("puzzles", {
          puzzleNumber: 135,
          date: "2025-12-25",
          targetYear: 2000,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 10,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
      });

      // Query without maxDate (backward compatible)
      const result = await t.query(api.puzzles.getArchivePuzzles, {
        page: 1,
        pageSize: 10,
      });

      expect(result.totalCount).toBe(2); // Both puzzles
      expect(result.puzzles).toHaveLength(2);
    });
  });

  describe("getTotalPuzzles", () => {
    it("returns count of all puzzles", async () => {
      const t = convexTest(schema, modules);

      await t.run(async (ctx) => {
        await ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date: "2024-01-01",
          targetYear: 1990,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 100,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
        await ctx.db.insert("puzzles", {
          puzzleNumber: 2,
          date: "2024-01-02",
          targetYear: 1991,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 150,
          avgGuesses: 2.8,
          updatedAt: Date.now(),
        });
      });

      const result = await t.query(api.puzzles.getTotalPuzzles, {});

      expect(result.count).toBe(2);
    });

    it("returns zero when no puzzles exist", async () => {
      const t = convexTest(schema, modules);

      const result = await t.query(api.puzzles.getTotalPuzzles, {});

      expect(result.count).toBe(0);
    });
  });

  describe("getPuzzleYears", () => {
    it("returns unique years sorted descending", async () => {
      const t = convexTest(schema, modules);

      await t.run(async (ctx) => {
        await ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date: "2024-01-01",
          targetYear: 1969,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 100,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
        await ctx.db.insert("puzzles", {
          puzzleNumber: 2,
          date: "2024-01-02",
          targetYear: 1945,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 100,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
        await ctx.db.insert("puzzles", {
          puzzleNumber: 3,
          date: "2024-01-03",
          targetYear: 1969, // Duplicate year
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 100,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
      });

      const result = await t.query(api.puzzles.getPuzzleYears, {});

      expect(result.years).toEqual([1969, 1945]); // Unique, descending
    });

    it("returns empty array when no puzzles exist", async () => {
      const t = convexTest(schema, modules);

      const result = await t.query(api.puzzles.getPuzzleYears, {});

      expect(result.years).toEqual([]);
    });
  });

  describe("getAllPuzzles (puzzles/queries)", () => {
    it("returns all puzzles", async () => {
      const t = convexTest(schema, modules);

      await t.run(async (ctx) => {
        await ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date: "2024-01-01",
          targetYear: 1990,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 100,
          avgGuesses: 3.0,
          updatedAt: Date.now(),
        });
        await ctx.db.insert("puzzles", {
          puzzleNumber: 2,
          date: "2024-01-02",
          targetYear: 2000,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 200,
          avgGuesses: 2.5,
          updatedAt: Date.now(),
        });
      });

      // Access via puzzles/queries path (not re-exported in barrel)
      const puzzles = await t.query(puzzlesQueries.getAllPuzzles, {});

      expect(puzzles).toHaveLength(2);
    });
  });
});

/**
 * Puzzle Mutation Tests using convex-test
 *
 * Tests game state mutations with authoritative scoring.
 */

describe("puzzles/mutations", () => {
  describe("submitGuess", () => {
    it("creates new play record on first guess", async () => {
      const t = convexTest(schema, modules);

      let puzzleId: Id<"puzzles">;
      const clerkId = "guess_test_1";

      await t.run(async (ctx) => {
        await ctx.db.insert("users", {
          clerkId,
          email: "guess@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });

        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date: "2024-01-15",
          targetYear: 1969,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });
      });

      // An invalid calendar year must not consume the first attempt.
      const player = t.withIdentity({ subject: clerkId });
      await expect(
        player.mutation(puzzlesMutations.submitGuess, {
          puzzleId: puzzleId!,
          guess: 0,
        }),
      ).rejects.toThrow(/nonzero/);

      const result = await player.mutation(puzzlesMutations.submitGuess, {
        puzzleId: puzzleId!,
        guess: 1970,
      });

      expect(result.correct).toBe(false);
      expect(result.guesses).toEqual([1970]);
      expect(result.targetYear).toBe(1969);
    });

    it("returns correct: true on exact match", async () => {
      const t = convexTest(schema, modules);

      let puzzleId: Id<"puzzles">;
      const clerkId = "guess_test_2";

      await t.run(async (ctx) => {
        await ctx.db.insert("users", {
          clerkId,
          email: "correct@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });

        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 2,
          date: "2024-01-15",
          targetYear: 1945,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });
      });

      const result = await t
        .withIdentity({ subject: clerkId })
        .mutation(puzzlesMutations.submitGuess, {
          puzzleId: puzzleId!,
          guess: 1945,
        });

      expect(result.correct).toBe(true);
      expect(result.guesses).toEqual([1945]);
    });

    it("throws error on completed puzzle", async () => {
      const t = convexTest(schema, modules);

      let userId: Id<"users">;
      let puzzleId: Id<"puzzles">;
      const clerkId = "guess_test_3";

      await t.run(async (ctx) => {
        userId = await ctx.db.insert("users", {
          clerkId,
          email: "completed@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });

        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 3,
          date: "2024-01-15",
          targetYear: 2000,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });

        // Create completed play
        await ctx.db.insert("plays", {
          userId,
          puzzleId,
          guesses: [2000],
          completedAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      await expect(
        t.withIdentity({ subject: clerkId }).mutation(puzzlesMutations.submitGuess, {
          puzzleId: puzzleId!,
          guess: 2001,
        }),
      ).rejects.toThrow("Puzzle already completed");
    });

    it("throws error when max attempts reached", async () => {
      const t = convexTest(schema, modules);

      let userId: Id<"users">;
      let puzzleId: Id<"puzzles">;
      const clerkId = "guess_test_4";

      await t.run(async (ctx) => {
        userId = await ctx.db.insert("users", {
          clerkId,
          email: "maxed@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });

        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 4,
          date: "2024-01-15",
          targetYear: 1990,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });

        // Create play with 6 wrong guesses
        await ctx.db.insert("plays", {
          userId,
          puzzleId,
          guesses: [1980, 1981, 1982, 1983, 1984, 1985],
          updatedAt: Date.now(),
        });
      });

      await expect(
        t.withIdentity({ subject: clerkId }).mutation(puzzlesMutations.submitGuess, {
          puzzleId: puzzleId!,
          guess: 1990,
        }),
      ).rejects.toThrow("Maximum attempts reached");
    });
  });

  describe("submitRange", () => {
    it("creates play record with correct range on first submission", async () => {
      const t = convexTest(schema, modules);

      let puzzleId: Id<"puzzles">;
      const clerkId = "range_test_1";

      await t.run(async (ctx) => {
        await ctx.db.insert("users", {
          clerkId,
          email: "range@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });

        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 10,
          date: "2024-01-15",
          targetYear: 1969,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });
      });

      const result = await t
        .withIdentity({ subject: clerkId })
        .mutation(puzzlesMutations.submitRange, {
          puzzleId: puzzleId!,
          start: 1960,
          end: 1980,
          hintsUsed: 0,
        });

      expect(result.contained).toBe(true);
      expect(result.range.start).toBe(1960);
      expect(result.range.end).toBe(1980);
      expect(result.totalScore).toBeGreaterThan(0);
      expect(result.attemptsRemaining).toBe(5);
    });

    it("normalizes inverted range bounds", async () => {
      const t = convexTest(schema, modules);

      let puzzleId: Id<"puzzles">;
      const clerkId = "range_test_2";

      await t.run(async (ctx) => {
        await ctx.db.insert("users", {
          clerkId,
          email: "inverted@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });

        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 11,
          date: "2024-01-15",
          targetYear: 1945,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });
      });

      // Submit with end < start (inverted)
      const result = await t
        .withIdentity({ subject: clerkId })
        .mutation(puzzlesMutations.submitRange, {
          puzzleId: puzzleId!,
          start: 1950, // Higher value first
          end: 1940, // Lower value second
          hintsUsed: 1,
        });

      // Should be normalized to 1940-1950
      expect(result.range.start).toBe(1940);
      expect(result.range.end).toBe(1950);
      expect(result.contained).toBe(true);
    });

    it("returns contained: false when target not in range", async () => {
      const t = convexTest(schema, modules);

      let puzzleId: Id<"puzzles">;
      const clerkId = "range_test_3";

      await t.run(async (ctx) => {
        await ctx.db.insert("users", {
          clerkId,
          email: "miss@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });

        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 12,
          date: "2024-01-15",
          targetYear: 1969,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });
      });

      const result = await t
        .withIdentity({ subject: clerkId })
        .mutation(puzzlesMutations.submitRange, {
          puzzleId: puzzleId!,
          start: 1980,
          end: 2000,
          hintsUsed: 2,
        });

      expect(result.contained).toBe(false);
      expect(result.totalScore).toBe(0);
      expect(result.attemptsRemaining).toBe(5);
    });

    it("accumulates ranges on subsequent submissions", async () => {
      const t = convexTest(schema, modules);

      let userId: Id<"users">;
      let puzzleId: Id<"puzzles">;
      const clerkId = "range_test_4";

      await t.run(async (ctx) => {
        userId = await ctx.db.insert("users", {
          clerkId,
          email: "multi@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });

        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 13,
          date: "2024-01-15",
          targetYear: 1969,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });

        // Create play with one failed range
        await ctx.db.insert("plays", {
          userId,
          puzzleId,
          ranges: [{ start: 1980, end: 2000, hintsUsed: 0, score: 0, timestamp: Date.now() }],
          totalScore: 0,
          updatedAt: Date.now(),
        });
      });

      const result = await t
        .withIdentity({ subject: clerkId })
        .mutation(puzzlesMutations.submitRange, {
          puzzleId: puzzleId!,
          start: 1960,
          end: 1975,
          hintsUsed: 1,
        });

      expect(result.ranges).toHaveLength(2);
      expect(result.attemptsRemaining).toBe(4);
      expect(result.contained).toBe(true);
    });

    it("throws error on non-existent puzzle", async () => {
      const t = convexTest(schema, modules);

      let fakePuzzleId: Id<"puzzles">;
      const clerkId = "range_test_5";

      await t.run(async (ctx) => {
        await ctx.db.insert("users", {
          clerkId,
          email: "nopuzzle@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });

        // Create and delete puzzle to get valid ID format
        fakePuzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 999,
          date: "2024-01-15",
          targetYear: 1900,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });
        await ctx.db.delete(fakePuzzleId);
      });

      await expect(
        t.withIdentity({ subject: clerkId }).mutation(puzzlesMutations.submitRange, {
          puzzleId: fakePuzzleId!,
          start: 1960,
          end: 1980,
          hintsUsed: 0,
        }),
      ).rejects.toThrow("Puzzle not found");
    });
    it("increments totalPlays and perfectGames on first win and records completedAt on 6-miss loss", async () => {
      const t = convexTest(schema, modules);

      let winUserId: Id<"users">;
      let lossUserId: Id<"users">;
      let puzzleId: Id<"puzzles">;

      await t.run(async (ctx) => {
        winUserId = await ctx.db.insert("users", {
          clerkId: "range_stats_win",
          email: "win@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });
        lossUserId = await ctx.db.insert("users", {
          clerkId: "range_stats_loss",
          email: "loss@test.com",
          currentStreak: 2,
          longestStreak: 2,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });
        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 20,
          date: "2024-01-15",
          targetYear: 1969,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });
      });

      // First-guess win increments totalPlays and perfectGames
      await t.withIdentity({ subject: "range_stats_win" }).mutation(puzzlesMutations.submitRange, {
        puzzleId: puzzleId!,
        start: 1969,
        end: 1969,
        hintsUsed: 0,
      });

      const winUser = await t.run((ctx) => ctx.db.get(winUserId!));
      expect(winUser?.totalPlays).toBe(1);
      expect(winUser?.perfectGames).toBe(1);

      // Six misses via submitRange set completedAt and increment totalPlays without perfectGames
      const lossPlayer = t.withIdentity({ subject: "range_stats_loss" });
      for (const year of [1900, 1910, 1920, 1930, 1940, 1950]) {
        await lossPlayer.mutation(puzzlesMutations.submitRange, {
          puzzleId: puzzleId!,
          start: year,
          end: year,
          hintsUsed: 0,
        });
      }

      const [lossUser, lossPlay] = await t.run(async (ctx) => [
        await ctx.db.get(lossUserId!),
        await ctx.db
          .query("plays")
          .withIndex("by_user_puzzle", (q) => q.eq("userId", lossUserId!).eq("puzzleId", puzzleId!))
          .first(),
      ]);
      expect(lossPlay?.completedAt).toBeTypeOf("number");
      expect(lossUser?.totalPlays).toBe(1);
      expect(lossUser?.perfectGames).toBe(0);
    });

    it("records completedAt and totalPlays on 6-miss loss via submitGuess", async () => {
      const t = convexTest(schema, modules);

      let userId: Id<"users">;
      let puzzleId: Id<"puzzles">;

      await t.run(async (ctx) => {
        userId = await ctx.db.insert("users", {
          clerkId: "guess_loss_complete",
          email: "guessloss@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });
        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 21,
          date: "2024-01-15",
          targetYear: 1969,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });
      });

      const player = t.withIdentity({ subject: "guess_loss_complete" });
      for (const guess of [1900, 1910, 1920, 1930, 1940, 1950]) {
        await player.mutation(puzzlesMutations.submitGuess, {
          puzzleId: puzzleId!,
          guess,
        });
      }

      const [user, play] = await t.run(async (ctx) => [
        await ctx.db.get(userId!),
        await ctx.db
          .query("plays")
          .withIndex("by_user_puzzle", (q) => q.eq("userId", userId!).eq("puzzleId", puzzleId!))
          .first(),
      ]);
      expect(play?.completedAt).toBeTypeOf("number");
      expect(user?.totalPlays).toBe(1);
      expect(user?.perfectGames).toBe(0);
    });

    it("does not credit perfectGames when submitRange reports guessCount > 1", async () => {
      const t = convexTest(schema, modules);

      let twoGuessUserId: Id<"users">;
      let oneGuessUserId: Id<"users">;
      let puzzleId: Id<"puzzles">;

      await t.run(async (ctx) => {
        twoGuessUserId = await ctx.db.insert("users", {
          clerkId: "closer_two_guess",
          email: "twoguess@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });
        oneGuessUserId = await ctx.db.insert("users", {
          clerkId: "closer_one_guess",
          email: "oneguess@test.com",
          currentStreak: 0,
          longestStreak: 0,
          totalPlays: 0,
          perfectGames: 0,
          updatedAt: Date.now(),
        });
        puzzleId = await ctx.db.insert("puzzles", {
          puzzleNumber: 22,
          date: "2024-01-16",
          targetYear: 1969,
          events: ["E1", "E2", "E3", "E4", "E5", "E6"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: Date.now(),
        });
      });

      // Closer mode: 1 miss + 1 hit sends exact winning range with guessCount: 2
      await t.withIdentity({ subject: "closer_two_guess" }).mutation(puzzlesMutations.submitRange, {
        puzzleId: puzzleId!,
        start: 1969,
        end: 1969,
        hintsUsed: 0,
        guessCount: 2,
      });

      const [twoGuessUser, twoGuessPlay, puzzleAfterTwo] = await t.run(async (ctx) => [
        await ctx.db.get(twoGuessUserId!),
        await ctx.db
          .query("plays")
          .withIndex("by_user_puzzle", (q) =>
            q.eq("userId", twoGuessUserId!).eq("puzzleId", puzzleId!),
          )
          .first(),
        await ctx.db.get(puzzleId!),
      ]);
      expect(twoGuessPlay?.completedAt).toBeTypeOf("number");
      expect(twoGuessPlay?.guessCount).toBe(2);
      expect(twoGuessUser?.totalPlays).toBe(1);
      expect(twoGuessUser?.perfectGames).toBe(0);
      expect(puzzleAfterTwo?.avgGuesses).toBe(2);

      // Closer mode: first-guess win sends guessCount: 1 -> credits perfectGames
      await t.withIdentity({ subject: "closer_one_guess" }).mutation(puzzlesMutations.submitRange, {
        puzzleId: puzzleId!,
        start: 1969,
        end: 1969,
        hintsUsed: 0,
        guessCount: 1,
      });

      const [oneGuessUser, puzzleAfterBoth] = await t.run(async (ctx) => [
        await ctx.db.get(oneGuessUserId!),
        await ctx.db.get(puzzleId!),
      ]);
      expect(oneGuessUser?.totalPlays).toBe(1);
      expect(oneGuessUser?.perfectGames).toBe(1);
      expect(puzzleAfterBoth?.avgGuesses).toBe(1.5);

      // Invalid guessCount is rejected
      await expect(
        t.withIdentity({ subject: "closer_one_guess" }).mutation(puzzlesMutations.submitRange, {
          puzzleId: puzzleId!,
          start: 1969,
          end: 1969,
          hintsUsed: 0,
          guessCount: 0,
        }),
      ).rejects.toThrow("Invalid guess count");
    });
  });
});
