import { v } from "convex/values";
import { getAuthenticatedUser } from "../users/helpers";
import { mutation } from "../_generated/server";
import { dayDifference, getUTCDateString, mergeStreaks } from "../lib/streakCalculation";

/**
 * Anonymous Migration - Anonymous User Data Merge
 *
 * Module: Single responsibility - migrate anonymous data to authenticated accounts
 * Deep Module Value: Hides complex merge logic behind simple interface
 *
 * Exports:
 * - mergeAnonymousState: Merge anonymous game progress (plays) to authenticated account
 * - mergeAnonymousStreak: Merge anonymous streaks with server streaks using validation
 *
 * Security:
 * - Validates all anonymous data (untrusted client-side localStorage)
 * - Bounds streaks by what was playable (no future days, none before the first puzzle)
 * - Defensive error handling (doesn't break auth flow on merge failures)
 *
 * Merge Strategy:
 * - Game state: Prefer more progress (longer guess list)
 * - Streaks: Join days that overlap or touch, each counted once; otherwise the most
 *   recent streak stays current and the longer one is kept as longestStreak
 *
 * Dependencies:
 * - Database: users, plays, puzzles tables
 * - Convex auth: getUserIdentity() for authentication
 * - streakCalculation: Date utilities and consecutive day logic
 */

/**
 * Validation result for anonymous streak data
 */
interface StreakValidationResult {
  isValid: boolean;
  reason?: string;
}

/**
 * Validate anonymous streak data to prevent client-side manipulation
 *
 * Anonymous streak data comes from localStorage and is UNTRUSTED.
 * This function ensures the data is plausible and prevents users from
 * arbitrarily inflating their streaks by calling the mutation directly.
 *
 * An honest streak must never be refused, so the only bounds are what was
 * actually playable:
 * 1. Date is a real ISO YYYY-MM-DD day
 * 2. Date is at most one day ahead of UTC (a player's local day can be; see puzzleType.ts)
 * 3. Streak count is a non-negative whole number
 * 4. Streak does not begin before the first puzzle was published
 *
 * @param streakCount - Claimed streak length
 * @param lastCompletedDate - Claimed last completion date
 * @param firstPuzzleDate - Date of the earliest puzzle, when there is one
 * @returns Validation result with isValid flag and optional reason
 */
export function validateAnonymousStreak(
  streakCount: number,
  lastCompletedDate: string,
  firstPuzzleDate?: string,
): StreakValidationResult {
  // Rule 1: Validate date format
  const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoDatePattern.test(lastCompletedDate)) {
    return {
      isValid: false,
      reason: "Invalid date format (expected YYYY-MM-DD)",
    };
  }

  // Verify it's a real date (not 2024-13-45)
  const lastDate = new Date(lastCompletedDate + "T00:00:00.000Z");
  if (isNaN(lastDate.getTime())) {
    return {
      isValid: false,
      reason: "Invalid date value",
    };
  }

  // Ensure date roundtrips correctly (catches edge cases)
  if (getUTCDateString(lastDate) !== lastCompletedDate) {
    return {
      isValid: false,
      reason: "Date does not roundtrip correctly",
    };
  }

  // Rule 2: No further ahead than the easternmost player's local day
  if (dayDifference(getUTCDateString(), lastCompletedDate) > 1) {
    return {
      isValid: false,
      reason: "Date cannot be in the future",
    };
  }

  // Rule 3: Whole, non-negative number of days
  if (!Number.isSafeInteger(streakCount) || streakCount < 0) {
    return {
      isValid: false,
      reason: "Streak count must be a non-negative whole number",
    };
  }

  // Rule 4: Every day of the streak needs a puzzle to have been played
  if (firstPuzzleDate && streakCount > dayDifference(firstPuzzleDate, lastCompletedDate) + 1) {
    return {
      isValid: false,
      reason: "Streak begins before the first puzzle",
    };
  }

  return { isValid: true };
}

/**
 * Range guess schema for validation
 */
const rangeGuessValidator = v.object({
  start: v.number(),
  end: v.number(),
  hintsUsed: v.number(),
  score: v.number(),
  timestamp: v.number(),
});

/**
 * Merge anonymous game state when user authenticates
 *
 * Called during sign-in to migrate localStorage game progress to authenticated account.
 * Preserves more progress if both anonymous and authenticated played same puzzle.
 * Now supports both legacy guesses and new range-based guesses.
 *
 * @param puzzleId - Puzzle being merged
 * @param guesses - Anonymous user's legacy guesses (numbers)
 * @param ranges - Anonymous user's range guesses (new format)
 * @param isComplete - Whether anonymous user completed puzzle
 * @param hasWon - Whether anonymous user won
 * @returns Success status and message
 */
export const mergeAnonymousState = mutation({
  args: {
    puzzleId: v.id("puzzles"),
    guesses: v.array(v.number()),
    ranges: v.optional(v.array(rangeGuessValidator)),
    guessCount: v.optional(v.number()),
    isComplete: v.boolean(),
    hasWon: v.boolean(),
  },
  handler: async (ctx, { puzzleId, guesses, ranges, guessCount, isComplete, hasWon }) => {
    // Check authentication
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated - cannot merge anonymous state");
    }

    // Get the current user (supports bridged Better Auth & legacy identities)
    const user = await getAuthenticatedUser(ctx);

    if (!user) {
      throw new Error("User not found - cannot merge anonymous state");
    }

    // Don't process empty game state
    const hasGuesses = guesses && guesses.length > 0;
    const hasRanges = ranges && ranges.length > 0;
    if (!hasGuesses && !hasRanges) {
      return { success: true, message: "No anonymous state to merge" };
    }

    try {
      // Check if user already has a play record for this puzzle
      const existingPlay = await ctx.db
        .query("plays")
        .withIndex("by_user_puzzle", (q) => q.eq("userId", user._id).eq("puzzleId", puzzleId))
        .first();

      // Calculate total score from ranges if available
      const totalScore = ranges ? ranges.reduce((sum, r) => sum + r.score, 0) : undefined;
      const validGuessCount =
        typeof guessCount === "number" && Number.isSafeInteger(guessCount) && guessCount >= 1
          ? guessCount
          : undefined;

      if (existingPlay) {
        // User already played this puzzle - merge if anonymous had more progress
        const existingGuessCount = existingPlay.guesses?.length ?? 0;
        const existingRangeCount = existingPlay.ranges?.length ?? 0;
        const anonymousGuessCount = guesses?.length ?? 0;
        const anonymousRangeCount = ranges?.length ?? 0;

        // Compare progress: more guesses/ranges = more progress
        const anonymousHasMoreProgress =
          anonymousGuessCount > existingGuessCount || anonymousRangeCount > existingRangeCount;

        if (anonymousHasMoreProgress) {
          // Anonymous user made more progress, update with their data
          await ctx.db.patch(existingPlay._id, {
            guesses: hasGuesses ? guesses : existingPlay.guesses,
            ranges: hasRanges ? ranges : existingPlay.ranges,
            totalScore: totalScore ?? existingPlay.totalScore,
            ...(validGuessCount !== undefined && {
              guessCount: Math.max(existingPlay.guessCount ?? 0, validGuessCount),
            }),
            completedAt: isComplete && hasWon ? Date.now() : existingPlay.completedAt,
            updatedAt: Date.now(),
          });
        }
        // Otherwise keep existing authenticated progress
      } else {
        // Create new play record from anonymous state
        await ctx.db.insert("plays", {
          userId: user._id,
          puzzleId: puzzleId,
          guesses: hasGuesses ? guesses : undefined,
          ranges: hasRanges ? ranges : undefined,
          totalScore,
          ...(validGuessCount !== undefined && { guessCount: validGuessCount }),
          completedAt: isComplete && hasWon ? Date.now() : undefined,
          updatedAt: Date.now(),
        });

        // Update user stats if this was a completed puzzle
        if (isComplete && hasWon) {
          const updates: Partial<{
            totalPlays: number;
            perfectGames: number;
            updatedAt: number;
          }> = {
            totalPlays: user.totalPlays + 1,
            updatedAt: Date.now(),
          };

          // Check if it was a perfect game (1 guess or 1 range)
          const totalAttempts = Math.max(
            (guesses?.length ?? 0) + (ranges?.length ?? 0),
            validGuessCount ?? 0,
          );
          if (totalAttempts === 1) {
            updates.perfectGames = user.perfectGames + 1;
          }

          await ctx.db.patch(user._id, updates);
        }
      }

      return {
        success: true,
        message: existingPlay
          ? "Anonymous state merged with existing progress"
          : "Anonymous state migrated to account",
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error("[mergeAnonymousState] Failed to merge anonymous state:", {
        error: errorMessage,
        userId: user._id,
        puzzleId,
        guessCount: guesses?.length ?? 0,
        rangeCount: ranges?.length ?? 0,
        timestamp: new Date().toISOString(),
      });

      // Don't throw - we don't want to break the auth flow
      // Just log the error and return success
      return {
        success: false,
        message: `Failed to merge anonymous state: ${errorMessage}`,
      };
    }
  },
});

/**
 * Merge anonymous streak data when user signs in
 *
 * Called during sign-in to merge localStorage streaks with server streaks.
 * Validates the anonymous data, then joins both histories (see mergeStreaks).
 * Safe to repeat: merging the same streak again changes nothing.
 *
 * @param anonymousStreak - Anonymous streak length
 * @param anonymousLastCompletedDate - Anonymous last completion date
 * @returns Merged streak, and `merged`: whether the account now holds the anonymous
 *   streak. The device must keep its own copy unless `merged` is true.
 */
export const mergeAnonymousStreak = mutation({
  args: {
    anonymousStreak: v.number(),
    anonymousLastCompletedDate: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated - cannot merge anonymous streak");
    }

    // Get the current user (supports bridged Better Auth & legacy identities)
    const user = await getAuthenticatedUser(ctx);

    if (!user) {
      throw new Error("User not found - cannot merge anonymous streak");
    }

    // Don't process if anonymous streak is 0 or invalid
    if (args.anonymousStreak === 0 || !args.anonymousLastCompletedDate) {
      return {
        merged: true,
        mergedStreak: user.currentStreak,
        message: "No anonymous streak to merge",
      };
    }

    // CRITICAL SECURITY: Validate anonymous streak data
    // Anonymous data comes from client-side localStorage and is UNTRUSTED
    // Users could manipulate this data or call this mutation directly with fake values
    const firstPuzzle = await ctx.db.query("puzzles").withIndex("by_date").first();
    const validation = validateAnonymousStreak(
      args.anonymousStreak,
      args.anonymousLastCompletedDate,
      firstPuzzle?.date,
    );

    if (!validation.isValid) {
      console.warn("[mergeAnonymousStreak] Invalid anonymous streak data:", {
        reason: validation.reason,
        userId: user._id,
        clerkId: identity.subject,
        anonymousStreak: args.anonymousStreak,
        anonymousLastCompletedDate: args.anonymousLastCompletedDate,
        timestamp: new Date().toISOString(),
      });

      return {
        merged: false,
        mergedStreak: user.currentStreak,
        message: `Invalid anonymous data: ${validation.reason}`,
      };
    }

    try {
      const { currentStreak, lastCompletedDate, longestRun } = mergeStreaks(user, {
        currentStreak: args.anonymousStreak,
        lastCompletedDate: args.anonymousLastCompletedDate,
      });

      await ctx.db.patch(user._id, {
        currentStreak,
        longestStreak: Math.max(user.longestStreak, longestRun),
        lastCompletedDate,
        updatedAt: Date.now(),
      });

      return {
        merged: true,
        mergedStreak: currentStreak,
        message: "Streak merged successfully",
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error("[mergeAnonymousStreak] Failed to merge streaks:", {
        error: errorMessage,
        userId: user._id,
        anonymousStreak: args.anonymousStreak,
        serverStreak: user.currentStreak,
        timestamp: new Date().toISOString(),
      });

      // Don't throw - return error info but don't break auth flow
      return {
        merged: false,
        mergedStreak: user.currentStreak,
        message: `Failed to merge: ${errorMessage}`,
      };
    }
  },
});
