import { describe, it, expect } from "vitest";
import { arrangements, award, placementResult, tally } from "./placements";
import { evaluateOrdering, getCorrectOrder } from "./attemptScoring";

const events = [12, -44, 1990, 1066, -200, 1776].map((year, i) => ({
  id: "event" + i,
  text: "Story " + i,
  year,
}));
const moves = [0, 2, 2, 0, 4].map((slot, i) => ({ slot, timestamp: 100 + i }));

describe("single-story Order", () => {
  it("grows from one to five points and gives independent credit after a miss", () => {
    expect(tally(events, moves)).toEqual({ points: [1, 2, 3, 4, 5], score: 15, max: 15 });
    const missed = [{ ...moves[0], slot: 1 }, ...moves.slice(1)];
    expect(tally(events, missed).score).toBe(14);
    expect(award([{ ...events[0], year: -44 }, events[1]], 1, 0)).toBe(1);
    expect(award([{ ...events[0], year: -44 }, events[1]], 1, 1)).toBe(1);
  });

  it("round-trips all 720 possible hands as server-checkable arrangements", () => {
    for (let k = 0; k < 720; k++) {
      let n = k;
      const plays = moves.map((m, i) => {
        const slot = n % (i + 2);
        n = Math.floor(n / (i + 2));
        return { ...m, slot };
      });
      const log = arrangements(events, plays);
      expect(log.at(-1)?.ordering).toEqual(getCorrectOrder(events));
      for (const { ordering, timestamp, ...feedback } of log) {
        expect(new Set(ordering).size).toBe(6);
        expect({ ...feedback, ordering }).toEqual(evaluateOrdering(ordering, events));
        expect(timestamp).toBeGreaterThan(0);
      }
      expect(placementResult(events, log)).toEqual(tally(events, plays));
    }
  });

  it("preserves old scores and rejects damaged or partial drafts", () => {
    const old = arrangements(events, moves);
    old.at(-1)!.timestamp += 100;
    expect(placementResult(events, old)).toBeNull();
    expect(placementResult(events, old.slice(-1))).toBeNull();
    expect(() => arrangements(events, moves.slice(0, -1))).toThrow();
    expect(() => arrangements(events, [{ slot: 2, timestamp: 5 }, ...moves.slice(1)])).toThrow();
  });
});
