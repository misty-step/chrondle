import { isClassicWinHistory } from "../../src/lib/classicHistory";
import { isCalendarYear } from "../../src/lib/calendarYear";
import { v } from "convex/values";
import { mutation, internalMutation } from "../_generated/server";
import { getAuthenticatedUser } from "../users/helpers";
import { Id } from "../_generated/dataModel";
import { updatePuzzleStats } from "../lib/puzzleHelpers";
import { updateUserStreak } from "../lib/streakHelpers";
import { NormalizedPlay, RangeRecord, normalizePlayData } from "../lib/migrationHelpers";
import { scoreRange } from "../../src/lib/scoring";
import type { HintCount } from "../../src/types/range";

/**
 * Puzzle Mutations - Game State Changes
 *
 * Module: Single responsibility - game state mutations
 * Deep Module Value: Hides complex play/stats/streak logic behind simple submitGuess API
 *
 * Exports:
 * - submitGuess: Submit a single-year guess for authenticated users
 * - submitRange: Submit a range guess with authoritative scoring
 *
 * Dependencies:
 * - updatePuzzleStats: Imported from lib/puzzleHelpers.ts
 * - updateUserStreak: Imported from lib/streakHelpers.ts
 */

// Game configuration
const MAX_ATTEMPTS = 6;

function ensureHintLevel(level: number): HintCount {
  if (Number.isFinite(level) && level >= 0 && level <= 6) {
    return level as HintCount;
  }
  throw new Error(`Invalid hint level: ${level}`);
}

function normalizeGuessCount(guessCount: number | undefined): number | undefined {
  if (guessCount === undefined) {
    return undefined;
  }
  if (Number.isSafeInteger(guessCount) && guessCount >= 1) {
    return guessCount;
  }
  throw new Error(`Invalid guess count: ${guessCount}`);
}

function getAttemptCount(play: NormalizedPlay | null): number {
  if (!play) {
    return 0;
  }
  return play.ranges.length;
}

async function recordCompletedClassicUserStats(
  ctx: Parameters<typeof updatePuzzleStats>[0],
  userId: Id<"users">,
  options: { won: boolean; attemptCount: number },
): Promise<void> {
  const user = await ctx.db.get(userId);
  if (!user) return;

  await ctx.db.patch(userId, {
    totalPlays: user.totalPlays + 1,
    perfectGames:
      options.won && options.attemptCount === 1 ? user.perfectGames + 1 : user.perfectGames,
    updatedAt: Date.now(),
  });
}

async function handlePostRangeSubmission(
  ctx: Parameters<typeof updatePuzzleStats>[0],
  userId: Id<"users">,
  puzzleId: Id<"puzzles">,
  puzzleDate: string,
  hasWon: boolean,
  hasLost: boolean,
  attemptCount: number,
  localDate?: string,
): Promise<void> {
  if (hasWon) {
    await updatePuzzleStats(ctx, puzzleId);
    await recordCompletedClassicUserStats(ctx, userId, { won: true, attemptCount });
    try {
      await updateUserStreak(ctx, userId, true, puzzleDate, localDate);
    } catch (error) {
      console.error("[submitRange] Streak update failed (non-critical):", error);
    }
    return;
  }

  if (hasLost) {
    await updatePuzzleStats(ctx, puzzleId);
    await recordCompletedClassicUserStats(ctx, userId, { won: false, attemptCount });
    try {
      await updateUserStreak(ctx, userId, false, puzzleDate, localDate);
    } catch (error) {
      console.error("[submitRange] Streak update failed (non-critical):", error);
    }
  }
}

/**
 * Submit a guess for an authenticated user
 *
 * Handles:
 * - Creating/updating play records
 * - Checking correctness against puzzle target year
 * - Updating puzzle statistics on completion
 * - Managing user streaks (daily puzzles only)
 * - Enforcing MAX_ATTEMPTS limit
 *
 * Security: userId is derived from auth context, not client args.
 *
 * @param puzzleId - Puzzle being played
 * @param guess - Year guess
 * @returns Guess result with correctness and updated state
 */
export const submitGuess = mutation({
  args: {
    puzzleId: v.id("puzzles"),
    guess: v.number(),
  },
  handler: async (ctx, args) => {
    // Security: derive userId from auth context, never trust client
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Authentication required");
    }

    const user = await getAuthenticatedUser(ctx);
    if (!user) {
      throw new Error("User not found");
    }
    const userId = user._id;

    if (!isCalendarYear(args.guess)) throw new Error("Expected a nonzero integer year");
    const puzzle = await ctx.db.get(args.puzzleId);
    if (!puzzle) {
      throw new Error("Puzzle not found");
    }

    // Check if play record exists
    const existingPlay = await ctx.db
      .query("plays")
      .withIndex("by_user_puzzle", (q) => q.eq("userId", userId).eq("puzzleId", args.puzzleId))
      .first();

    const isCorrect = args.guess === puzzle.targetYear;

    if (existingPlay) {
      // Don't allow guesses on completed puzzles
      if (existingPlay.completedAt) {
        throw new Error("Puzzle already completed");
      }

      const existingGuesses = existingPlay.guesses ?? [];

      if (existingGuesses.length >= MAX_ATTEMPTS) {
        throw new Error("Maximum attempts reached");
      }

      // Add guess to existing play
      const updatedGuesses = [...existingGuesses, args.guess];
      const hasLost = !isCorrect && updatedGuesses.length >= MAX_ATTEMPTS;
      const now = Date.now();

      await ctx.db.patch(existingPlay._id, {
        guesses: updatedGuesses,
        completedAt: isCorrect || hasLost ? now : undefined,
        updatedAt: now,
      });

      // Update puzzle stats, user totals, and streak
      if (isCorrect) {
        await updatePuzzleStats(ctx, args.puzzleId);
        await recordCompletedClassicUserStats(ctx, userId, {
          won: true,
          attemptCount: updatedGuesses.length,
        });

        // Update streak with error handling to prevent breaking puzzle submission
        try {
          await updateUserStreak(ctx, userId, true, puzzle.date);
        } catch (error) {
          console.error("[submitGuess] Streak update failed (non-critical):", error);
          // Continue - puzzle submission still succeeds even if streak update fails
        }
      } else if (hasLost) {
        await updatePuzzleStats(ctx, args.puzzleId);
        await recordCompletedClassicUserStats(ctx, userId, {
          won: false,
          attemptCount: updatedGuesses.length,
        });

        // Game lost - reset streak to 0 (only for today's daily puzzle)
        try {
          await updateUserStreak(ctx, userId, false, puzzle.date);
        } catch (error) {
          console.error("[submitGuess] Streak update failed (non-critical):", error);
          // Continue - puzzle submission still succeeds even if streak update fails
        }
      }

      return {
        correct: isCorrect,
        guesses: updatedGuesses,
        targetYear: puzzle.targetYear,
      };
    } else {
      // Create new play record
      await ctx.db.insert("plays", {
        userId,
        puzzleId: args.puzzleId,
        guesses: [args.guess],
        completedAt: isCorrect ? Date.now() : undefined,
        updatedAt: Date.now(),
      });

      // Update puzzle stats, user totals, and streak
      if (isCorrect) {
        await updatePuzzleStats(ctx, args.puzzleId);
        await recordCompletedClassicUserStats(ctx, userId, { won: true, attemptCount: 1 });
        await updateUserStreak(ctx, userId, true, puzzle.date);
      }
      // Note: For new play records, we never have MAX_ATTEMPTS on first submission
      // Loss streak reset only happens in the existing play path above

      return {
        correct: isCorrect,
        guesses: [args.guess],
        targetYear: puzzle.targetYear,
      };
    }
  },
});

export const submitRange = mutation({
  args: {
    puzzleId: v.id("puzzles"),
    start: v.number(),
    end: v.number(),
    hintsUsed: v.number(),
    guessCount: v.optional(v.number()),
    classicMisses: v.optional(v.array(v.object({ year: v.number(), hintsUsed: v.number() }))),
    attemptsExhausted: v.optional(v.boolean()),
    localDate: v.optional(v.string()), // Sent only when the puzzle's day has not begun for the player
  },
  handler: async (ctx, args) => {
    // Security: derive userId from auth context, never trust client
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Authentication required");
    }

    const user = await getAuthenticatedUser(ctx);
    if (!user) {
      throw new Error("User not found");
    }
    const userId = user._id;

    const puzzle = await ctx.db.get(args.puzzleId);
    if (!puzzle) {
      throw new Error("Puzzle not found");
    }

    const hintLevel = ensureHintLevel(args.hintsUsed);
    const reportedGuessCount = normalizeGuessCount(args.guessCount);
    const timestamp = Date.now();

    // Normalize range bounds (handle inverted ranges)
    const normalizedStart = Math.min(args.start, args.end);
    const normalizedEnd = Math.max(args.start, args.end);

    // Derive containment from bounds check - independent of score
    // This prevents edge case where max-width correct ranges score 0
    const contained = normalizedStart <= puzzle.targetYear && puzzle.targetYear <= normalizedEnd;
    const score = scoreRange(normalizedStart, normalizedEnd, puzzle.targetYear, 0, hintLevel);

    const rangeEntry: RangeRecord = {
      start: normalizedStart,
      end: normalizedEnd,
      hintsUsed: hintLevel,
      score,
      timestamp,
    };

    const initialRanges: RangeRecord[] = (args.classicMisses ?? []).map(({ year, hintsUsed }) => ({
      start: year,
      end: year,
      hintsUsed,
      score: 0,
      timestamp,
    }));
    initialRanges.push(rangeEntry);
    if (
      args.classicMisses &&
      !isClassicWinHistory(
        initialRanges,
        reportedGuessCount,
        puzzle.events.length,
        puzzle.targetYear,
      )
    ) {
      throw new Error("Invalid Classic win history");
    }

    const existingPlay = await ctx.db
      .query("plays")
      .withIndex("by_user_puzzle", (q) => q.eq("userId", userId).eq("puzzleId", args.puzzleId))
      .first();

    if (existingPlay) {
      if (existingPlay.completedAt) {
        throw new Error("Puzzle already completed");
      }

      const normalizedPlay = normalizePlayData(existingPlay);
      if (!normalizedPlay) {
        throw new Error("Unable to normalize play record");
      }

      if (getAttemptCount(normalizedPlay) >= MAX_ATTEMPTS) {
        throw new Error("Maximum attempts reached");
      }

      const updatedRanges = [...normalizedPlay.ranges, ...initialRanges];
      const totalScore = normalizedPlay.totalScore + score;
      const hasLost =
        !contained && (args.attemptsExhausted === true || updatedRanges.length >= MAX_ATTEMPTS);
      const attemptCount = Math.max(
        updatedRanges.length,
        existingPlay.guessCount ?? 0,
        reportedGuessCount ?? 0,
      );

      await ctx.db.patch(existingPlay._id, {
        ranges: updatedRanges,
        guesses: existingPlay.guesses ?? [],
        totalScore,
        ...(reportedGuessCount !== undefined && { guessCount: attemptCount }),
        completedAt: contained || hasLost ? timestamp : existingPlay.completedAt,
        updatedAt: timestamp,
      });

      await handlePostRangeSubmission(
        ctx,
        userId,
        args.puzzleId,
        puzzle.date,
        contained,
        hasLost,
        attemptCount,
        args.localDate,
      );

      return {
        contained,
        range: rangeEntry,
        ranges: updatedRanges,
        totalScore,
        attemptsRemaining: hasLost ? 0 : Math.max(0, MAX_ATTEMPTS - updatedRanges.length),
        targetYear: puzzle.targetYear,
      };
    }

    const hasLost = !contained && args.attemptsExhausted === true;
    const totalScore = score;
    const attemptCount = Math.max(initialRanges.length, reportedGuessCount ?? 0);

    await ctx.db.insert("plays", {
      userId,
      puzzleId: args.puzzleId,
      guesses: [],
      ranges: initialRanges,
      totalScore,
      ...(reportedGuessCount !== undefined && { guessCount: attemptCount }),
      completedAt: contained || hasLost ? timestamp : undefined,
      updatedAt: timestamp,
    });

    await handlePostRangeSubmission(
      ctx,
      userId,
      args.puzzleId,
      puzzle.date,
      contained,
      hasLost,
      attemptCount,
      args.localDate,
    );

    return {
      contained,
      range: rangeEntry,
      ranges: initialRanges,
      totalScore,
      attemptsRemaining: hasLost ? 0 : Math.max(0, MAX_ATTEMPTS - initialRanges.length),
      targetYear: puzzle.targetYear,
    };
  },
});

/**
 * Internal mutation to update puzzle events and quality after Judge evaluation
 *
 * Called by optimizePuzzleComposition action to:
 * - Reorder events based on Judge's Hard → Easy recommendation
 * - Store quality scores for analytics
 *
 * @param puzzleId - Puzzle to update
 * @param events - Reordered events (Hard → Easy)
 * @param puzzleQuality - Quality scores from Judge
 */
export const updatePuzzleEvents = internalMutation({
  args: {
    puzzleId: v.id("puzzles"),
    events: v.array(v.string()),
    puzzleQuality: v.object({
      qualityScore: v.number(),
      composition: v.object({
        topicDiversity: v.number(),
        geographicSpread: v.number(),
        difficultyGradient: v.number(),
        guessability: v.number(),
      }),
      orderingRationale: v.optional(v.string()),
      judgedAt: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    const { puzzleId, events, puzzleQuality } = args;

    const puzzle = await ctx.db.get(puzzleId);
    if (!puzzle) {
      throw new Error(`Puzzle ${puzzleId} not found`);
    }

    if (puzzle.editorReviewId) {
      throw new Error("Editor-approved clues cannot change without a new editor pass");
    }

    // Check if puzzle has been played - don't update mid-game
    const existingPlay = await ctx.db
      .query("plays")
      .withIndex("by_puzzle", (q) => q.eq("puzzleId", puzzleId))
      .first();

    if (existingPlay) {
      console.log(
        `[updatePuzzleEvents] Skipping update for puzzle ${puzzleId} - already has plays`,
      );
      return;
    }

    await ctx.db.patch(puzzleId, {
      events,
      puzzleQuality,
      updatedAt: Date.now(),
    });

    console.log(
      `[updatePuzzleEvents] Updated puzzle ${puzzleId} with quality score ${puzzleQuality.qualityScore.toFixed(2)}`,
    );
  },
});
