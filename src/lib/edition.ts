// Only transient decisions live here. The existing game stores own completion.
export function readDraft(key?: string): unknown {
  if (!key) return null;
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function saveDraft(key: string | undefined, value: unknown) {
  if (!key) return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing can disable storage. Play still works in memory. */
  }
}

export function draftKey(mode: "classic" | "order", puzzle: string, player: string | null) {
  return ["chrondle", "draft", mode, puzzle, player ?? "guest"].join(".");
}
