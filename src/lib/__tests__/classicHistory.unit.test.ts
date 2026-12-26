import { afterEach, expect, it, vi } from "vitest";
import { isClassicWinHistory } from "../classicHistory";

// Workers can start at the Unix epoch before the first request supplies the time.
vi.hoisted(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(0);
});

afterEach(() => {
  vi.useRealTimers();
});

it("checks Classic misses and answers against the request year after Worker startup", () => {
  vi.setSystemTime(new Date("2026-06-01T00:00:00Z"));
  const valid = (miss: number, answer: number) =>
    isClassicWinHistory(
      [miss, answer].map((year) => ({ start: year, end: year, hintsUsed: 0 })),
      2,
      6,
      answer,
    );

  expect(valid(1980, 1969)).toBe(true);
  expect(valid(1900, 1989)).toBe(true);
  expect(valid(2026, 1969)).toBe(true);
  expect(valid(2027, 1969)).toBe(false);
  expect(valid(0, 1989)).toBe(false);
  expect(valid(-3001, 1989)).toBe(false);
});
