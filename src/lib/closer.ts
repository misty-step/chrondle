import { GAME_CONFIG } from "./constants";
import type { Era } from "./eraUtils";
import { readDraft } from "./edition";

export type Try = { year: number; clue: number };
export type Trail = {
  version: 1;
  text: string;
  era: Era;
  clue: number;
  misses: Try[];
  solved?: number;
};

export function validYear(n: number) {
  return Number.isInteger(n) && n !== 0 && n >= GAME_CONFIG.MIN_YEAR && n <= GAME_CONFIG.MAX_YEAR;
}

export function loadTrail(key: string | undefined, clues: number, answer: number): Trail {
  const raw = readDraft(key) as Partial<Trail> | null;
  const empty: Trail = { version: 1, text: "", era: "AD", clue: 0, misses: [] };
  if (raw?.version !== 1 || !Array.isArray(raw.misses)) return empty;
  const validClue = (n: unknown): n is number =>
    typeof n === "number" && Number.isInteger(n) && n >= 0 && n < clues;
  const years = new Set<number>();
  // A pre-bank draft can have the reader turned back to an earlier page.
  let highest = 0;
  const misses = raw.misses
    .filter((item) => {
      if (
        !item ||
        !validYear(item.year) ||
        item.year === answer ||
        years.has(item.year) ||
        !validClue(item.clue)
      )
        return false;
      years.add(item.year);
      return true;
    })
    .map(({ year, clue }) => {
      highest = Math.max(highest, clue);
      return { year, clue: highest };
    });
  return {
    version: 1,
    misses,
    text: typeof raw.text === "string" && /^\d{0,4}$/.test(raw.text) ? raw.text : "",
    era: raw.era === "BC" ? "BC" : "AD",
    clue: Math.max(highest, validClue(raw.clue) ? raw.clue : 0),
    solved: raw.solved === answer ? answer : undefined,
  };
}

export function dateOf(year: number) {
  return Math.abs(year) + (year < 0 ? " BC" : " AD");
}
