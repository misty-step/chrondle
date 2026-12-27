"use client";

import { useEffect } from "react";
import { useAppAuth } from "@/lib/auth/client";
import { getLocalDateString } from "@/lib/time/dailyDate";
import { useStreak } from "./useStreak";

/** A guest can arrive with a finished edition from a friend's early link.
 * Only credit it on its local day. Signed-in finishes are credited on the server. */
export function useDailyStreak(finishedDate?: string) {
  const streak = useStreak();
  const { isLoaded, isSignedIn } = useAppAuth();
  const {
    streakData: { lastPlayedDate, currentStreak },
    updateStreak,
  } = streak;
  useEffect(() => {
    if (
      isLoaded &&
      !isSignedIn &&
      finishedDate === getLocalDateString() &&
      (lastPlayedDate < finishedDate || (lastPlayedDate === finishedDate && !currentStreak))
    ) {
      updateStreak(true);
    }
  }, [isLoaded, isSignedIn, finishedDate, lastPlayedDate, currentStreak, updateStreak]);
  return streak;
}
