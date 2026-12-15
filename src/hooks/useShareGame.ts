"use client";

import { useState, useEffect } from "react";
import { generateClassicShareText } from "@/lib/sharing";
import { useWebShare } from "@/hooks/useWebShare";
import type { RangeGuess } from "@/types/range";

export type ShareStatus = "idle" | "success" | "error";

interface UseShareGameOptions {
  edition?: "daily" | "archive";
  onSuccess?: () => void;
  onError?: () => void;
  missDistance?: number | null;
  missDirection?: "earlier" | "later" | null;
}

export function useShareGame(
  ranges: RangeGuess[],
  totalScore: number,
  hasWon: boolean,
  puzzleNumber?: number,
  options?: UseShareGameOptions,
) {
  const { onSuccess, onError, missDistance, missDirection } = options || {};
  const { share, canShare, shareMethod, isSharing } = useWebShare();
  const [shareStatus, setShareStatus] = useState<ShareStatus>("idle");

  const shareText = generateClassicShareText(ranges, totalScore, hasWon, puzzleNumber, {
    missDistance,
    missDirection,
    ...(options?.edition && { edition: options.edition }),
  });

  // Reset status after delay
  useEffect(() => {
    if (shareStatus === "success" || shareStatus === "error") {
      const timer = setTimeout(() => {
        setShareStatus("idle");
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [shareStatus]);

  const shareGame = async () => {
    const success = await share(shareText);

    if (success) {
      setShareStatus("success");
      onSuccess?.();

      if (hasWon) {
        window.dispatchEvent(new CustomEvent("chrondle:celebrate"));
      }
    } else {
      setShareStatus("error");
      onError?.();
    }
  };

  return {
    shareGame,
    shareStatus,
    canShare,
    shareMethod,
    isSharing,
  };
}
