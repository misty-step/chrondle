import prints from "./prints.json";

// Classic predates event IDs. Resolve its exact dated text to the same permanent
// print as the archived Order and Table card. The index contains opaque keys
// only, never an answer list. No art is fabricated for an unillustrated event.
export function editionKey(year: number, story: string) {
  const text = JSON.stringify([year, story.trim().normalize()]);
  let a = 2166136261,
    b = 5381;
  for (const char of text) {
    const n = char.codePointAt(0)!;
    a = Math.imul(a ^ n, 16777619);
    b = Math.imul(b, 33) ^ n;
  }
  return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, "0")).join("");
}

export function printId(
  year: number,
  story: string,
  index: Readonly<Record<string, string>> = prints,
) {
  return index[editionKey(year, story)];
}

export function illustration(id: string | undefined) {
  return id && /^[a-f0-9]{20}$/.test(id) ? `url("/events/${id}.webp")` : undefined;
}
