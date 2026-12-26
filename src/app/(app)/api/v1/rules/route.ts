import { GAME_CONFIG } from "@/lib/constants";
import { HEADLESS_API_VERSION } from "@/lib/headless/types";
import { getYearBounds, headlessJson } from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return headlessJson(
    {
      apiVersion: HEADLESS_API_VERSION,
      service: "chrondle",
      version: process.env.NEXT_PUBLIC_APP_VERSION || "development",
      yearBounds: getYearBounds(),
      classic: {
        defaultMaxAttempts: GAME_CONFIG.MAX_GUESSES,
        maxClues: GAME_CONFIG.MAX_GUESSES,
        variants: ["classic", "closer"],
        feedbackDirections: ["higher", "lower", "exact"],
      },
      order: {
        anchorIncluded: true,
        roundsPerPuzzle: 5,
      },
      table: {
        endpoint: "/api/table",
        minPlayers: 2,
        maxPlayers: 12,
        actions: ["create", "join", "sync", "start", "place", "next"],
      },
    },
    {
      status: 200,
      cacheControl: "public, max-age=60, stale-while-revalidate=300",
    },
  );
}
