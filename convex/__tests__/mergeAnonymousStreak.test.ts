import { describe, expect, it } from "vitest";
import { calculateStreakUpdate, getUTCDateString, mergeStreaks } from "../lib/streakCalculation";

const day = (n: number) => getUTCDateString(new Date(Date.UTC(2025, 11, n)));
const run = (currentStreak: number, lastCompletedDate?: string) => ({
  currentStreak,
  lastCompletedDate,
});

describe("mergeStreaks", () => {
  it("agrees with a plain set of days for every small pair of runs", () => {
    // Runs cross a month and a year boundary (day 28 = Dec 28, day 34 = Jan 3).
    const runs: { start: number; end: number }[] = [];
    for (let start = 28; start <= 37; start++) {
      for (let end = start; end <= 37; end++) runs.push({ start, end });
    }
    const asRun = ({ start, end }: { start: number; end: number }) =>
      run(end - start + 1, day(end));

    for (const a of runs) {
      for (const b of runs) {
        const played = new Set<number>();
        for (const { start, end } of [a, b]) for (let d = start; d <= end; d++) played.add(d);
        const last = Math.max(...played);
        let expected = 0;
        while (played.has(last - expected)) expected++;

        const merged = mergeStreaks(asRun(a), asRun(b));
        expect(merged).toEqual({
          currentStreak: expected,
          lastCompletedDate: day(last),
          longestRun: Math.max(expected, a.end - a.start + 1, b.end - b.start + 1),
        });
        // Order does not matter, and repeating the merge changes nothing.
        expect(mergeStreaks(asRun(b), asRun(a))).toEqual(merged);
        expect(mergeStreaks(merged, asRun(b))).toMatchObject({
          currentStreak: merged.currentStreak,
          lastCompletedDate: merged.lastCompletedDate,
        });
      }
    }
  });

  it("keeps the live streak growing the next day when the old one was longer", () => {
    const merged = mergeStreaks(run(10, day(1)), run(5, day(20)));
    expect(merged).toEqual({ currentStreak: 5, lastCompletedDate: day(20), longestRun: 10 });
    expect(
      calculateStreakUpdate(merged.lastCompletedDate!, merged.currentStreak, day(21), true),
    ).toMatchObject({ type: "increment", newStreak: 6 });
  });

  it("never replaces a streak with an empty side", () => {
    expect(mergeStreaks(run(0), run(5, day(20)))).toMatchObject(run(5, day(20)));
    expect(mergeStreaks(run(5, day(20)), run(0, day(21)))).toMatchObject(run(5, day(20)));
    expect(mergeStreaks(run(0), run(0))).toMatchObject({ currentStreak: 0 });
  });

  it("does not lower a legacy account streak that has no date", () => {
    expect(mergeStreaks(run(50), run(5, day(20)))).toMatchObject(run(50, day(20)));
  });
});
