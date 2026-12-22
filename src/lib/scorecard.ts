export type CardData = {
  mode: "Classic" | "Order" | "Table";
  number?: number;
  summary: string;
  detail: string;
  invite?: string;
  seal?: string;
};

/** Pass the site being played on: a table's room exists only there. */
export function cardContent(data: CardData, origin = "https://www.chrondle.app") {
  const { mode, number, summary, detail, invite } = data;
  const path = invite
    ? "/table?room=" + encodeURIComponent(invite)
    : number
      ? "/archive/" + (mode === "Classic" ? "puzzle" : "order") + "/" + number
      : "/" + mode.toLowerCase();
  // Say exactly where the link goes. A daily address would change at midnight.
  const promise = invite
    ? "No account needed:"
    : number
      ? "Play this same puzzle:"
      : "Start your own table:";
  const title = "Chrondle " + mode + (number ? " #" + number : "");
  const text = [title, summary, data.seal, detail].filter(Boolean).join("\n");
  const url = origin + path;
  return { title, text, url, promise, copy: text + "\n" + promise + "\n" + url };
}

// Each number is the count in hand at submission. Run length notation keeps
// even a very long game lossless while bounding a share to at most six groups.
export function classicCard(counts: number[], number?: number): CardData {
  const total = counts.length;
  const used = counts[total - 1];
  const runs: { clues: number; times: number }[] = [];
  for (const n of counts) {
    const last = runs.at(-1);
    if (last && last.clues === n) last.times++;
    else runs.push({ clues: n, times: 1 });
  }
  const compact = total > 18;
  const marks = compact
    ? runs.map(({ clues, times }) => clues + "×" + times).join("  ")
    : counts.join(" ");
  return {
    mode: "Classic",
    number,
    summary:
      total +
      (total === 1 ? " guess" : " guesses") +
      " · " +
      used +
      (used === 1 ? " clue" : " clues"),
    detail: (compact ? "Clues × guesses" : "Clues per guess") + "\n" + marks,
  };
}
