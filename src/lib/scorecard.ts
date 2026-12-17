export type CardData = {
  mode: "Classic" | "Order" | "Table";
  number?: number;
  archive?: boolean;
  summary: string;
  detail: string;
  invite?: string;
  seal?: string;
};

export function cardContent(data: CardData) {
  const { mode, number, archive, summary, detail, invite } = data;
  const route = mode.toLowerCase();
  const path = invite
    ? "/table?room=" + encodeURIComponent(invite)
    : archive && number
      ? "/archive/" + (mode === "Classic" ? "puzzle" : "order") + "/" + number
      : "/" + route;
  const title = "Chrondle " + mode + (number ? " #" + number : "");
  const text = [title, summary, data.seal, detail].filter(Boolean).join("\n");
  const url = "https://www.chrondle.app" + path;
  return { title, text, url, copy: text + "\n" + url };
}

// Each number is the count in hand at submission. Run length notation keeps
// even a very long game lossless while bounding a share to at most six groups.
export function classicCard(counts: number[], number?: number, archive?: boolean): CardData {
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
    archive,
    summary:
      total +
      (total === 1 ? " guess" : " guesses") +
      " · " +
      used +
      (used === 1 ? " clue" : " clues"),
    detail: (compact ? "Clues × guesses" : "Clues per guess") + "\n" + marks,
  };
}
