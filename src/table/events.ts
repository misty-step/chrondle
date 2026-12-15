// Private to the Table worker. New games only draw from finished daily prints.
export type EventCard = { year: number; story: string; print?: string };
type Print = EventCard & { date: string; print: string };
type Edition = { date: string; events: { year: number }[] };
type Classic = { date: string; targetYear: number };
const day = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

export function publishedCards(books: Print[], classic: Classic[], order: Edition[], now: number) {
  // Yesterday may still be live west of UTC. Protect both daily calendars.
  const cutoff = iso(now - 2 * day);
  const reserved = new Set(classic.filter((p) => p.date > cutoff).map((p) => p.targetYear));
  for (const puzzle of order) {
    if (puzzle.date > cutoff) for (const e of puzzle.events) reserved.add(e.year);
  }
  const seen = new Set<string>();
  const cards: EventCard[] = [];
  for (const { year, story, print, date } of books) {
    if (!date || date > cutoff || !/^[a-f0-9]{20}$/.test(print) || seen.has(print)) continue;
    if (!Number.isSafeInteger(year) || !year || reserved.has(year)) continue;
    if (!story?.trim() || story.length > 180 || /\b\d{3,4}\s*(?:BC|AD|CE|BCE)?\b/i.test(story))
      continue;
    seen.add(print);
    cards.push({ year, story, print });
  }
  return cards;
}

type Env = {
  LIBRARY_ORIGIN: string;
  PRINTS: { get(key: string): Promise<{ json(): Promise<{ cards: Print[] }> } | null> };
};

let cached: { expires: number; cards: EventCard[] } | undefined;
export async function library(env: Env, now: number) {
  if (cached && now < cached.expires) return cached.cards;
  async function query<T>(path: string): Promise<T[]> {
    const res = await fetch(new URL("/api/query", env.LIBRARY_ORIGIN), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, args: [{ page: 1, pageSize: 40 }] }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error("Library unavailable");
    const data = (await res.json()) as { value?: { puzzles: T[] } };
    if (!data.value?.puzzles?.length) throw new Error("Library unavailable");
    return data.value.puzzles;
  }
  const [shelf, classic, order] = await Promise.all([
    env.PRINTS.get("state.json"),
    query<Classic>("puzzles:getArchivePuzzles"),
    query<Edition>("orderPuzzles:getArchiveOrderPuzzles"),
  ]);
  if (!shelf) throw new Error("No library");
  const cards = publishedCards((await shelf.json()).cards, classic, order, now);
  if (new Set(cards.map((c) => c.year)).size < 7) throw new Error("Insufficient published years");
  cached = { cards, expires: Math.min(now + 900000, (Math.floor(now / day) + 1) * day) };
  return cards;
}
