import { isValidYear } from "./constants";

// The same checks apply when saving an API win and reopening older records.
// A range can represent a Classic guess only when both ends are the same year.
export function isClassicWinHistory(
  ranges: { start: number; end: number; hintsUsed: number }[],
  guessCount: number | undefined,
  clues: number,
  answer: number,
): boolean {
  const last = ranges[ranges.length - 1];
  if (!last || last.start !== answer || guessCount !== ranges.length) return false;
  const years = new Set<number>();
  let clue = 0;
  for (const { start, end, hintsUsed } of ranges) {
    if (
      start !== end ||
      !isValidYear(start) ||
      years.has(start) ||
      !Number.isInteger(hintsUsed) ||
      hintsUsed < clue ||
      hintsUsed >= Math.min(6, clues)
    )
      return false;
    years.add(start);
    clue = hintsUsed;
  }
  return true;
}
