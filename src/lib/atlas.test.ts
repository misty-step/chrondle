import { it, expect, vi } from "vitest";
import {
  blank,
  mergeBooks,
  discoveries,
  distinction,
  pair,
  mastery,
  distance,
  centuryName,
  century,
  keyOf,
  bookSchema,
  type Book,
  type Edition,
} from "./atlas";
import { saveBook } from "./atlasCloud";
import { cardContent, classicCard } from "./scorecard";

const first: Edition = {
  number: 1,
  mode: "Classic",
  date: "2026-12-17",
  archive: false,
  stories: [{ year: -1, text: "A new work." }],
  classic: { first: -1, guesses: 1, clues: 1 },
};
const second: Edition = {
  number: 1,
  mode: "Order",
  date: first.date,
  archive: false,
  stories: [...first.stories, { year: 1, text: "One year later." }],
  order: { points: [1, 1, 1, 1, 1] },
};
function collect(...editions: Edition[]): Book {
  return { editions, marks: {} };
}
it("keeps the missing zero out of centuries and guess distances", () => {
  expect(distance(-1, 1)).toBe(1);
  expect(distance(3, -3)).toBe(5);
  expect(centuryName(century(1900))).toBe("19th century");
  expect(centuryName(century(-1200))).toBe("12th century BC");
  expect(centuryName(century(2001))).toBe("21st century");
  expect(
    bookSchema.safeParse(collect({ ...first, stories: [{ year: 0, text: "Wrong era." }] })).success,
  ).toBe(false);
});
it("merges repeat discoveries and keeps a later removal of a favorite", () => {
  const key = keyOf(first.stories[0]);
  const book = mergeBooks(
    { ...collect(first), marks: { [key]: { on: false, at: 12 } } },
    { ...collect(second, first), marks: { [key]: { on: true, at: 10 } } },
  );
  expect(discoveries(book).map((d) => [d.year, d.favorite])).toEqual([
    [-1, false],
    [1, false],
  ]);
  expect(book.editions).toHaveLength(2);
  expect(mergeBooks(book, book)).toEqual(book);
});
it("distinguishes first guesses, small clue counts and near calls without rewarding brute force", () => {
  const award = (guesses: number, clues: number, start: number) =>
    distinction({ ...first, classic: { first: start, guesses, clues } });
  expect(distinction(first)).toBe("Bullseye");
  expect(award(3, 1, 80)).toBe("Historian");
  expect(award(15, 1, 80)).toBeUndefined();
  expect(award(4, 2, 5)).toBe("Close Call");
  expect(award(3, 2, 6)).toBeUndefined();
  expect(distinction(second)).toBe("Perfect Order");
  expect(distinction({ ...second, order: { points: [0, 1, 1, 1, 1] } })).toBeUndefined();
  const share = cardContent({ ...classicCard([1], 1), seal: distinction(first) }).copy;
  expect(share).toContain("Bullseye");
  expect(share).not.toContain("A new work");
});
it("requires the same daily edition and never grants a pair for archive, legacy or different dates", () => {
  expect(pair(first, collect(second))).toBe(true);
  expect(pair(second, collect(first))).toBe(true);
  expect(pair(first, collect({ ...second, archive: true }))).toBe(false);
  expect(pair(first, collect({ ...second, date: "2026-12-16" }))).toBe(false);
  expect(pair({ ...first, archive: true }, collect(second))).toBe(false);
  const legacy = { ...first, classic: undefined };
  expect(mastery(collect(legacy, second)).best).toBeNull();
  expect(mastery(mergeBooks(collect(legacy), collect(first, second))).pairs).toBe(1);
});
it("measures median precision only from known trails", () => {
  const book = collect(
    ...[1, 2, 5, 100].map((v, i) => ({
      ...first,
      number: i + 1,
      classic: { first: v, guesses: v, clues: 1 },
    })),
  );
  expect(mastery(book).miss).toBe(3.5);
  expect(mastery(book).strengths[0].count).toBe(4);
  expect(mastery(collect(first)).strengths).toHaveLength(0);
});
it("retries an optimistic write on the owner's private key without losing a concurrent finish", async () => {
  const get = vi
    .fn()
    .mockResolvedValueOnce(null)
    .mockResolvedValue({ etag: "new", json: async () => collect(second) });
  const put = vi.fn().mockResolvedValueOnce(null).mockResolvedValue({});
  const result = await saveBook({ get, put }, "player", collect(first));
  expect(get.mock.calls.every(([key]) => key === "v1/player")).toBe(true);
  expect(put.mock.calls[0][2].onlyIf.get("If-None-Match")).toBe("*");
  expect(put.mock.calls[1][2].onlyIf).toEqual({ etagMatches: "new" });
  expect(result.editions).toHaveLength(2);
  await saveBook({ get, put }, "player", blank());
  expect(put).toHaveBeenCalledTimes(2);
});
