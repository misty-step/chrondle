import { isValidYear } from "./constants";
import type { Era } from "./eraUtils";
import type { RangeGuess } from "@/types/range";
import { isClassicWinHistory } from "./classicHistory";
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

export { isValidYear as validYear };

// Only restore a complete set of exact guesses. Old range bets have no guess
// count, and some browser wins saved the count but only the winning year.
export function completedTrail(
  ranges: RangeGuess[],
  guessCount: number | undefined,
  clues: number,
  answer: number,
): Trail | undefined {
  if (!isClassicWinHistory(ranges, guessCount, clues, answer)) return;
  return {
    version: 1,
    text: "",
    era: answer < 0 ? "BC" : "AD",
    clue: ranges[ranges.length - 1].hintsUsed,
    misses: ranges.slice(0, -1).map(({ start, hintsUsed }) => ({ year: start, clue: hintsUsed })),
    solved: answer,
  };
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
        !isValidYear(item.year) ||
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

export { formatYear as dateOf } from "./displayFormatting";
