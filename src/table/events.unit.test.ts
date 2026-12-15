import { describe, it, expect } from "vitest";
import { publishedCards } from "./events";
import { draw } from "./game";

describe("Shared library deals", () => {
  it("deals published IDs without touching the two daily reservations or exposing the current calendar", () => {
    const card = (year: number, date = "2026-12-13", story = "Archived") => ({
      year,
      date,
      story,
      print: String(Math.abs(year)).padStart(20, "0"),
    });
    const cards = publishedCards(
      [
        card(11, "2026-12-15"),
        card(22, "2026-12-14"),
        card(-33),
        card(-33),
        card(44),
        card(55),
        card(66, undefined, "The 1969 landing"),
        card(0),
      ],
      [{ date: "2026-12-16", targetYear: 44 }],
      [{ date: "2026-12-15", events: [{ year: 55 }] }],
      Date.parse("2026-12-15T04:00Z"),
    );
    expect(cards).toEqual([{ print: card(-33).print, year: -33, story: "Archived" }]);
  });

  it("fills a rematch with every available fresh year while the library grows", () => {
    const cards = Array.from({ length: 8 }, (_, i) => ({ year: i + 1, story: "Story" }));
    const hand = draw([], cards);
    const next = draw(hand, cards);
    expect(next).toHaveLength(7);
    expect(new Set([...hand, ...next].map((c) => c.year)).size).toBe(8);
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
