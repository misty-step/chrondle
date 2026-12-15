import { describe, it, expect } from "vitest";
import { publishedCards } from "./events";
import { draw } from "./game";

describe("Shared library deals", () => {
  it("deals published IDs without touching the two daily reservations or exposing the current calendar", () => {
    const event = (id: string, year: number, text = id) => ({ id, year, text });
    const cards = publishedCards(
      [
        { date: "2026-12-15", events: [event("today", 12)] },
        { date: "2026-12-14", events: [event("still today somewhere", 22)] },
        {
          date: "2026-12-13",
          events: [
            event("archived", -33),
            event("archived", -33),
            event("current Classic", 44),
            event("invalid", 0),
            event("leak", 55, "The 1969 landing"),
          ],
        },
      ],
      [{ date: "2026-12-16", targetYear: 44 }],
      Date.parse("2026-12-15T04:00Z"),
    );
    expect(cards).toEqual([{ id: "archived", year: -33, story: "archived" }]);
  });

  it("draws unique years even with duplicate dates, and excludes the entire previous hand", () => {
    const cards = Array.from({ length: 50 }, (_, i) => ({
      year: Math.floor(i / 2) + 1,
      story: "Story " + i,
    }));
    const previous = draw([], cards);
    const next = draw(previous, cards);
    expect(new Set([...previous, ...next].map((c) => c.year)).size).toBe(14);
    expect(cards.length).toBe(50);
    expect(() => draw([], cards.slice(0, 12))).toThrow("Waiting for more stories");
  });
});
