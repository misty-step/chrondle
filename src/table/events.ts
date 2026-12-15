// Private to the Table worker. The same event IDs and printed text live in the
// daily archive. Fetch only when dealing, never on a player's turn or a reload.
export type EventCard = { year: number; story: string; id?: string };
type Edition = { date: string; events: { id: string; text: string; year: number }[] };
type Classic = { date: string; targetYear: number };
const day = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

export function publishedCards(archive: Edition[], classic: Classic[], now: number) {
  // Yesterday may still be live west of UTC. Keep the entire Classic buffer out.
  const cutoff = iso(now - 2 * day);
  const protectedYears = new Set(classic.filter((p) => p.date > cutoff).map((p) => p.targetYear));
  const seen = new Set<string>();
  const cards: EventCard[] = [];
  for (const puzzle of archive) {
    if (!puzzle.date || puzzle.date > cutoff) continue;
    for (const { id, year, text } of puzzle.events) {
      if (!id || seen.has(id) || !Number.isSafeInteger(year) || !year || protectedYears.has(year))
        continue;
      if (!text?.trim() || text.length > 180 || /\b\d{3,4}\s*(?:BC|AD|CE|BCE)?\b/i.test(text))
        continue;
      seen.add(id);
      cards.push({ id, year, story: text });
    }
  }
  return cards;
}

let cached: { expires: number; cards: EventCard[] } | undefined;
export async function library(origin: string, now: number) {
  if (cached && now < cached.expires) return cached.cards;
  async function query<T>(path: string, args: Record<string, unknown>): Promise<T[]> {
    const res = await fetch(new URL("/api/query", origin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, args: [args] }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error("Library unavailable");
    const data = (await res.json()) as { value?: { puzzles: T[] } };
    if (!data.value?.puzzles) throw new Error("Library unavailable");
    return data.value.puzzles;
  }
  const [archive, classic] = await Promise.all([
    query<Edition>("orderPuzzles:getArchiveOrderPuzzles", {
      page: 1,
      pageSize: 400,
      maxDate: iso(now - 2 * day),
    }),
    query<Classic>("puzzles:getArchivePuzzles", { page: 1, pageSize: 40 }),
  ]);
  const cards = publishedCards(archive, classic, now);
  if (new Set(cards.map((c) => c.year)).size < 14) throw new Error("Insufficient published years");
  cached = { cards, expires: Math.min(now + 3600000, (Math.floor(now / day) + 1) * day) };
  return cards;
}
