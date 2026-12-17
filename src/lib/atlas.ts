import { editionKey } from "./storyArt";
import { z } from "zod";

const year = z
  .number()
  .int()
  .min(-10000)
  .max(3000)
  .refine((n) => n !== 0);
export const editionSchema = z.object({
  mode: z.enum(["Classic", "Order"]),
  number: z.number().int().positive(),
  date: z
    .string()
    .regex(/^\d{4}-\d\d-\d\d$/)
    .optional(),
  archive: z.boolean(),
  stories: z
    .array(z.object({ year, text: z.string().min(1).max(1500) }))
    .min(1)
    .max(12),
  context: z.string().max(12000).optional(),
  classic: z
    .object({
      first: year,
      guesses: z.number().int().positive(),
      clues: z.number().int().min(1).max(6),
    })
    .optional(),
  order: z.object({ points: z.array(z.number().int().min(0).max(1)).length(5) }).optional(),
});
export const bookSchema = z.object({
  editions: z.array(editionSchema).max(20000),
  marks: z.record(
    z.string().regex(/^[a-f0-9]{16}$/),
    z.object({ on: z.boolean(), at: z.number().int().positive() }),
  ),
});
export type Book = z.infer<typeof bookSchema>;
export type Edition = z.infer<typeof editionSchema>;
export const blank = (): Book => ({ editions: [], marks: {} });
export const idOf = (e: Edition) => e.mode + "-" + e.number;
export const keyOf = (item: { year: number; text: string }) => editionKey(item.year, item.text);
export const century = (n: number) => Math.sign(n) * Math.ceil(Math.abs(n) / 100);
export function centuryName(n: number) {
  const c = Math.abs(n);
  const suffix =
    c % 100 >= 11 && c % 100 <= 13
      ? "th"
      : (({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[c % 10] ?? "th");
  return c + suffix + " century" + (n < 0 ? " BC" : "");
}
const axis = (n: number) => (n < 0 ? n + 1 : n);
export const distance = (a: number, b: number) => Math.abs(axis(a) - axis(b));
export function mergeBooks(base: Book, update: Book): Book {
  const all = new Map(base.editions.map((e) => [idOf(e), e]));
  for (const e of update.editions) {
    const old = all.get(idOf(e));
    // A legacy result has no reliable performance data. A replay must
    // never replace a recorded score or turn an archive into a daily.
    if (!old || (!old.classic && !old.order && (e.classic || e.order))) all.set(idOf(e), e);
  }
  const marks = { ...base.marks };
  for (const [k, v] of Object.entries(update.marks))
    if (!marks[k] || marks[k].at < v.at) marks[k] = v;
  return {
    editions: [...all.values()].sort(
      (a, b) =>
        (a.date ?? "").localeCompare(b.date ?? "") ||
        a.mode.localeCompare(b.mode) ||
        a.number - b.number,
    ),
    marks,
  };
}
export function discoveries(book: Book) {
  const unique = new Map<
    string,
    { key: string; year: number; text: string; edition: Edition; favorite: boolean }
  >();
  for (const e of book.editions)
    for (const story of e.stories) {
      const key = keyOf(story);
      if (!unique.has(key))
        unique.set(key, { ...story, key, edition: e, favorite: book.marks[key]?.on ?? false });
    }
  return [...unique.values()].sort((a, b) => a.year - b.year);
}
export type Discovery = ReturnType<typeof discoveries>[number];

export function distinction(e: Edition) {
  if (e.classic) {
    if (e.classic.guesses === 1) return "Bullseye";
    if (e.classic.clues === 1 && e.classic.guesses <= 3) return "Historian";
    if (distance(e.stories[0].year, e.classic.first) <= 5) return "Close Call";
  }
  if (e.order?.points.every(Boolean)) return "Perfect Order";
}
export function pair(e: Edition, book: Book) {
  const exceptional = (item: Edition) =>
    ["Bullseye", "Historian", "Perfect Order"].includes(distinction(item) ?? "");
  return (
    !!e.date &&
    !e.archive &&
    exceptional(e) &&
    book.editions.some(
      (other) =>
        !other.archive && other.mode !== e.mode && other.date === e.date && exceptional(other),
    )
  );
}
export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2;
}
export function mastery(book: Book) {
  const classic = book.editions.flatMap((e) =>
    e.classic
      ? [
          {
            ...e.classic,
            number: e.number,
            key: keyOf(e.stories[0]),
            date: e.date,
            century: century(e.stories[0].year),
            miss: distance(e.stories[0].year, e.classic.first),
          },
        ]
      : [],
  );
  const order = book.editions.flatMap((e) =>
    e.order ? [e.order.points.filter(Boolean).length] : [],
  );
  const byCentury = new Map<number, number[]>();
  for (const row of classic)
    byCentury.set(row.century, [...(byCentury.get(row.century) ?? []), row.miss]);
  const strengths = [...byCentury]
    .filter(([, list]) => list.length >= 3)
    .map(([period, list]) => ({ period, offset: median(list)!, count: list.length }))
    .sort((a, b) => a.offset - b.offset);
  return {
    classic,
    order,
    strengths,
    best: classic.length ? Math.min(...classic.map((c) => c.guesses)) : null,
    guesses: median(classic.map((c) => c.guesses)),
    miss: median(classic.map((c) => c.miss)),
    perfect: order.filter((n) => n === 5).length,
    pairs: book.editions.filter((e) => e.mode === "Classic" && pair(e, book)).length,
  };
}
