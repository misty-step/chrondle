import type { ConvexReactClient } from "convex/react";
import type { Id } from "convex/_generated/dataModel";
import { ORDER_SESSION_PREFIX, readSession } from "@/hooks/lib/orderSessionHelpers";
import { anyPublicApi } from "./convexAnyApi";
import { blank, bookSchema, type Edition } from "./atlas";
import { draftKey, readDraft } from "./edition";
import { loadTrail } from "./closer";
import { gameStateStorage } from "./secureStorage";
import { getLocalDateString } from "./time/dailyDate";
import { placementResult } from "./order/placements";
import type { OrderEvent } from "@/types/orderGameState";

// Only the guest browser can recognize these pre-Atlas saves. Never infer
// completion from a draft, and never turn a legacy save into a daily pair.
export async function earlierGames(client: ConvexReactClient) {
  const recovered = blank();
  const add = (row: Edition) => {
    if (bookSchema.safeParse({ editions: [row], marks: {} }).success) recovered.editions.push(row);
  };
  for (const { puzzleId, isComplete } of gameStateStorage.all()) {
    if (!isComplete) continue;
    const key = draftKey("classic", puzzleId, null) + ".closer";
    if (!readDraft(key)) continue;
    const p = await client.query(anyPublicApi.puzzles.getPuzzleById, { puzzleId });
    if (!p || p._id !== puzzleId) continue;
    const trail = loadTrail(key, p.events.length, p.targetYear);
    if (trail.solved !== p.targetYear) continue;
    add({
      mode: "Classic",
      archive: true,
      date: p.date,
      number: p.puzzleNumber,
      stories: p.events.map((text: string) => ({ year: p.targetYear, text })),
      context: p.historicalContext,
      classic: {
        first: trail.misses[0]?.year ?? p.targetYear,
        guesses: trail.misses.length + 1,
        clues: trail.clue + 1,
      },
    });
  }
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(ORDER_SESSION_PREFIX)) continue;
    const id = key.slice(ORDER_SESSION_PREFIX.length);
    const session = readSession(id as Id<"orderPuzzles">, []);
    if (!session?.completedAt) continue;
    const date = getLocalDateString(new Date(session.completedAt));
    const p = await client.query(anyPublicApi.orderPuzzles.getOrderPuzzleByDate, { date });
    if (!p || p._id !== id) continue;
    const events: OrderEvent[] = p.events;
    const result = placementResult(events, session.attempts);
    add({
      mode: "Order",
      archive: true,
      date,
      number: p.puzzleNumber,
      stories: events.map(({ year, text }) => ({ year, text })),
      order: result?.points.length === 5 ? { points: result.points } : undefined,
    });
  }
  return recovered;
}
