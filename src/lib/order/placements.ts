import { evaluateOrdering, getCorrectOrder } from "./attemptScoring";
import type { OrderAttempt, OrderEvent } from "@/types/orderGameState";

export type Placement = { slot: number; timestamp: number };
export const maximum = (rounds: number) => (rounds * (rounds + 1)) / 2;

export function isHistory(value: unknown, rounds: number): value is Placement[] {
  return (
    Array.isArray(value) &&
    value.length <= rounds &&
    value.every(
      (move, i) =>
        Number.isInteger(move?.slot) &&
        move.slot >= 0 &&
        move.slot <= i + 1 &&
        Number.isSafeInteger(move.timestamp),
    )
  );
}

export function chronological(events: OrderEvent[]) {
  return [...events].sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
}

export function award(events: OrderEvent[], round: number, slot: number) {
  const line = chronological(events.slice(0, round));
  const year = events[round].year;
  return (!slot || line[slot - 1].year <= year) && (slot === line.length || line[slot].year >= year)
    ? round
    : 0;
}

export function tally(events: OrderEvent[], moves: Placement[]) {
  const points = moves.map((m, i) => award(events, i + 1, m.slot));
  return { points, score: points.reduce((sum, n) => sum + n, 0), max: maximum(events.length - 1) };
}

// Save each submitted arrangement (played prefix + undealt queue) followed
// by the corrected timeline accepted by the player. Every entry can be
// recomputed by the existing server, including pair counts and position marks.
export function arrangements(events: OrderEvent[], moves: Placement[]): OrderAttempt[] {
  if (!isHistory(moves, events.length - 1) || moves.length !== events.length - 1 || !moves.length)
    throw new Error("Finish the timeline before saving.");
  const attempts = moves.map(({ slot, timestamp }, i) => {
    const ids = getCorrectOrder(events.slice(0, i + 1));
    ids.splice(slot, 0, events[i + 1].id);
    ids.push(...events.slice(i + 2).map((e) => e.id));
    return { ...evaluateOrdering(ids, events), timestamp };
  });
  attempts.push({
    ...evaluateOrdering(getCorrectOrder(events), events),
    timestamp: moves[moves.length - 1].timestamp,
  });
  return attempts;
}

// Old games store arbitrary whole-board permutations. Never rescore them.
export function placementResult(events: OrderEvent[], attempts: OrderAttempt[]) {
  const n = events.length;
  if (n < 2 || attempts.length !== n || attempts[n - 1].timestamp !== attempts[n - 2].timestamp)
    return null;
  const moves = attempts
    .slice(0, -1)
    .map(({ ordering, timestamp }, i) => ({ slot: ordering.indexOf(events[i + 1].id), timestamp }));
  if (!isHistory(moves, n - 1)) return null;
  const expected = arrangements(events, moves);
  if (
    attempts.some(
      (a, i) =>
        a.ordering.length !== n || a.ordering.some((id, k) => id !== expected[i].ordering[k]),
    )
  )
    return null;
  return tally(events, moves);
}
