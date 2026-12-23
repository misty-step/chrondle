"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useAppAuth } from "@/lib/auth/client";
import { useQuery, useMutation } from "convex/react";
import { anonymousStreakStorage } from "@/lib/secureStorage";
import { anyPublicApi } from "@/lib/convexAnyApi";
import {
  applyStreakUpdate,
  calculateStreakUpdate,
  dayDifference,
} from "../../convex/lib/streakCalculation";
import { getLocalDateString } from "@/lib/time/dailyDate";
import { STREAK_CONFIG } from "@/lib/constants";
import { logger } from "@/lib/logger";
import { useHydrated } from "@/hooks/useClientSnapshot";

/**
 * Streak data structure (compatible with existing interface)
 */
export interface StreakData {
  currentStreak: number;
  longestStreak: number;
  totalGamesPlayed: number;
  lastPlayedDate: string;
  playedDates: string[]; // Kept for compatibility, but not used
  achievements: string[];
}

/**
 * Return type for the useStreak hook
 */
interface UseStreakReturn {
  streakData: StreakData;
  /** `puzzleDate` is the day being completed; it defaults to the local calendar day. */
  updateStreak: (hasWon: boolean, puzzleDate?: string) => StreakData;
  hasNewAchievement: boolean;
  newAchievement: string | null;
  clearNewAchievement: () => void;
}

/**
 * Dual-mode streak hook: Convex for authenticated, localStorage for anonymous
 *
 * This hook provides streak tracking for both authenticated and anonymous users:
 * - Authenticated: Reads from Convex users table, updates via submitGuess mutation
 * - Anonymous: Reads from localStorage, updates locally with same calculation logic
 * - Migration: Automatically merges anonymous streaks when user signs in
 *
 * Module Responsibility: Provide streak data and update mechanism regardless of auth state
 * Hidden Complexity: Auth state branching, migration logic, dual persistence layers
 */
export function useStreak(): UseStreakReturn {
  const isHydrated = useHydrated();
  // Better Auth session state
  const { isSignedIn, user: authUser } = useAppAuth();

  // Convex user data (authenticated users only)
  const convexUser = useQuery(anyPublicApi.users.getCurrentUser, isSignedIn ? {} : "skip");

  // Anonymous streak from localStorage
  const [anonymousStreak, setAnonymousStreak] = useState(() => {
    if (typeof window === "undefined") {
      return { currentStreak: 0, lastCompletedDate: "" };
    }
    const stored = anonymousStreakStorage.get();
    return stored || { currentStreak: 0, lastCompletedDate: "" };
  });

  // Achievement state
  const [dismissedAchievement, setDismissedAchievement] = useState<string | null>(null);

  // Migration state - track if we've already migrated this session
  const hasMigratedRef = useRef(false);

  // Convex mutation for merging anonymous streaks
  const mergeStreakMutation = useMutation(anyPublicApi.users.mergeAnonymousStreak);

  // Derive streak data based on auth state
  const streakData = useMemo((): StreakData => {
    if (isSignedIn && convexUser) {
      // Authenticated: use Convex data
      return {
        currentStreak: convexUser.currentStreak,
        longestStreak: convexUser.longestStreak,
        totalGamesPlayed: convexUser.totalPlays,
        lastPlayedDate: convexUser.lastCompletedDate || "",
        playedDates: [], // Not used, kept for compatibility
        achievements: [], // TODO: Implement achievements in Convex
      };
    } else {
      // Browser storage has no server snapshot; expose it only after hydration.
      const currentStreak = isHydrated ? anonymousStreak.currentStreak : 0;
      return {
        currentStreak,
        longestStreak: currentStreak, // No history for anonymous
        totalGamesPlayed: 0, // Not tracked for anonymous
        lastPlayedDate: isHydrated ? anonymousStreak.lastCompletedDate : "",
        playedDates: [], // Not used
        achievements: [], // Not tracked for anonymous
      };
    }
  }, [isSignedIn, convexUser, anonymousStreak, isHydrated]);

  // Update streak function - routes to correct persistence layer
  const updateStreak = useCallback(
    (hasWon: boolean, puzzleDate: string = getLocalDateString()): StreakData => {
      if (isSignedIn && convexUser) {
        // Authenticated: Calculate optimistic update while backend processes
        // submitGuess mutation handles actual persistence, but we provide immediate feedback.
        // Day marker: the puzzle's own date, as on the server.
        const update = calculateStreakUpdate(
          convexUser.lastCompletedDate || null,
          convexUser.currentStreak,
          puzzleDate,
          hasWon,
        );

        // Apply optimistic update for immediate UI feedback
        const optimisticState = applyStreakUpdate(
          {
            currentStreak: convexUser.currentStreak,
            lastCompletedDate: convexUser.lastCompletedDate || null,
          },
          update,
        );

        logger.debug("[useStreak] Authenticated user - returning optimistic update:", {
          type: update.type,
          optimisticStreak: optimisticState.currentStreak,
          actualStreak: convexUser.currentStreak,
        });

        return {
          currentStreak: optimisticState.currentStreak,
          longestStreak: Math.max(convexUser.longestStreak, optimisticState.currentStreak),
          totalGamesPlayed: convexUser.totalPlays,
          lastPlayedDate: optimisticState.lastCompletedDate,
          playedDates: [],
          achievements: [],
        };
      } else {
        // Anonymous: calculate update and apply using discriminated union pattern
        let resultData: StreakData | null = null;

        setAnonymousStreak((prev) => {
          // Day marker: the puzzle's own date, as on the server. An earlier day
          // than the last completion never rewinds the streak.
          const isOlder =
            prev.lastCompletedDate !== "" && dayDifference(puzzleDate, prev.lastCompletedDate) > 0;
          const today = isOlder ? prev.lastCompletedDate : puzzleDate;

          // Calculate what should happen (explicit command pattern)
          const update = calculateStreakUpdate(
            prev.lastCompletedDate || null,
            prev.currentStreak,
            today,
            hasWon,
          );

          // Log the update for visibility
          logger.debug("[useStreak] Calculated streak update:", {
            type: update.type,
            reason: update.reason,
            currentStreak: prev.currentStreak,
          });

          // Apply the update to get new state
          const newState = applyStreakUpdate(prev, update);

          // Log same-day replays explicitly (this was the bug!)
          if (update.type === "no-change") {
            logger.debug("[useStreak] Same-day replay detected - preserving streak:", {
              preservedStreak: newState.currentStreak,
              date: newState.lastCompletedDate,
            });
          }

          // Save to localStorage (even for no-change, to ensure consistency)
          const saveSuccess = anonymousStreakStorage.set({
            currentStreak: newState.currentStreak,
            lastCompletedDate: newState.lastCompletedDate,
          });

          if (!saveSuccess) {
            logger.warn("[useStreak] Failed to save streak to localStorage");
          }

          // Prepare return data
          resultData = {
            currentStreak: newState.currentStreak,
            longestStreak: newState.currentStreak, // Anonymous users don't track history
            totalGamesPlayed: 0, // Not tracked for anonymous
            lastPlayedDate: newState.lastCompletedDate,
            playedDates: [],
            achievements: [],
          };

          return {
            currentStreak: newState.currentStreak,
            lastCompletedDate: newState.lastCompletedDate,
          };
        });

        // Return the calculated result
        return (
          resultData || {
            currentStreak: 0,
            longestStreak: 0,
            totalGamesPlayed: 0,
            lastPlayedDate: "",
            playedDates: [],
            achievements: [],
          }
        );
      }
    },
    [isSignedIn, convexUser], // Stable dependencies - no anonymousStreak
  );

  // Trigger migration when user signs in
  useEffect(() => {
    // A later sign-in on the same page may bring new guest days
    if (!isSignedIn) {
      hasMigratedRef.current = false;
      return;
    }

    // Only migrate once per sign-in
    if (hasMigratedRef.current) {
      return;
    }

    // Only migrate if signed in and Convex user exists
    // CRITICAL: Must wait for convexUser to be provisioned before attempting migration
    // First-time sign-ins won't have a Convex user until creation mutation completes
    if (!authUser || !convexUser) {
      return;
    }

    // Only migrate if there's an anonymous streak to merge.
    // Read the device copy itself: another tab may have saved a newer day.
    const sent = anonymousStreakStorage.get();
    if (!sent || sent.currentStreak === 0 || !sent.lastCompletedDate) {
      return;
    }

    logger.debug("[useStreak] Attempting anonymous streak migration:", {
      anonymousStreak: sent.currentStreak,
      anonymousDate: sent.lastCompletedDate,
    });

    mergeStreakMutation({
      anonymousStreak: sent.currentStreak,
      anonymousLastCompletedDate: sent.lastCompletedDate,
    })
      .then((result) => {
        // The device copy may be the only one: keep it unless the server confirms it has it
        if (result?.merged !== true) {
          hasMigratedRef.current = true;
          logger.error("[useStreak] Streak not merged, keeping the device copy:", result);
          return;
        }

        // A day saved while the merge was in flight still has to be merged
        const stored = anonymousStreakStorage.get();
        if (
          stored &&
          (stored.currentStreak !== sent.currentStreak ||
            stored.lastCompletedDate !== sent.lastCompletedDate)
        ) {
          setAnonymousStreak(stored);
          return;
        }

        hasMigratedRef.current = true;
        logger.info("[useStreak] Streak migration successful:", result);
        anonymousStreakStorage.remove();
        setAnonymousStreak({ currentStreak: 0, lastCompletedDate: "" });
      })
      .catch((error) => {
        logger.error("[useStreak] Streak migration failed:", error);
        // Allow retry for "User not found" errors (Convex user not yet provisioned)
        if (error?.message?.includes("User not found")) {
          logger.warn("[useStreak] User not found - will retry on next render");
          // Don't set hasMigratedRef so effect can retry once user is created
        } else {
          // For other errors, mark as migrated to prevent infinite retries
          hasMigratedRef.current = true;
          logger.error("[useStreak] Non-recoverable migration error - will not retry");
        }
      });
  }, [isSignedIn, authUser, convexUser, anonymousStreak, mergeStreakMutation]);

  const currentAchievement = useMemo(() => {
    if (streakData.currentStreak <= 0) {
      return null;
    }

    return STREAK_CONFIG.ACHIEVEMENTS.find((a) => a.threshold === streakData.currentStreak) ?? null;
  }, [streakData.currentStreak]);

  const newAchievement =
    currentAchievement &&
    !streakData.achievements.includes(currentAchievement.name) &&
    dismissedAchievement !== currentAchievement.name
      ? `${currentAchievement.emoji} ${currentAchievement.description}`
      : null;
  const hasNewAchievement = newAchievement !== null;

  const clearNewAchievement = useCallback(() => {
    setDismissedAchievement(currentAchievement?.name ?? null);
  }, [currentAchievement]);

  return useMemo(
    () => ({
      streakData,
      updateStreak,
      hasNewAchievement,
      newAchievement,
      clearNewAchievement,
    }),
    [streakData, updateStreak, hasNewAchievement, newAchievement, clearNewAchievement],
  );
}
