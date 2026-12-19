// Only transient decisions live here. The existing game stores own completion.
const DRAFT_KEY_PATTERN =
  /^chrondle\.draft\.(classic|order)\.([^.]+)\.([^.]+)((?:\.(?:closer|clues))?)$/;

/**
 * When a guest starts a puzzle before signing in, their draft lives under
 * `chrondle.draft.<mode>.<puzzle>.guest*`. Moving it to the signed-in player's
 * namespace (only when the player does not already have a saved draft for that
 * puzzle) keeps in-progress guesses intact across sign-in.
 */
export function claimGuestDrafts(player: string | null | undefined): number {
  if (!player || player === "guest" || typeof window === "undefined") return 0;
  let migrated = 0;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k) keys.push(k);
    }
    for (const guestKey of keys) {
      const match = DRAFT_KEY_PATTERN.exec(guestKey);
      if (!match || match[3] !== "guest") continue;
      const [, mode, puzzle, , suffix] = match;
      const targetKey = `chrondle.draft.${mode}.${puzzle}.${player}${suffix}`;
      const guestValue = window.localStorage.getItem(guestKey);
      if (guestValue === null) continue;
      if (window.localStorage.getItem(targetKey) === null) {
        window.localStorage.setItem(targetKey, guestValue);
        migrated++;
      }
      window.localStorage.removeItem(guestKey);
    }
  } catch {
    /* Private browsing can disable storage. Play still works in memory. */
  }
  return migrated;
}

export function readDraft(key?: string): unknown {
  if (!key) return null;
  try {
    const direct = window.localStorage.getItem(key);
    if (direct !== null) return JSON.parse(direct);

    // If reading a signed-in player's draft before claimGuestDrafts ran,
    // adopt any pending guest draft for this exact puzzle atomically.
    const match = DRAFT_KEY_PATTERN.exec(key);
    if (match && match[3] !== "guest") {
      const [, mode, puzzle, , suffix] = match;
      const guestKey = `chrondle.draft.${mode}.${puzzle}.guest${suffix}`;
      const guestValue = window.localStorage.getItem(guestKey);
      if (guestValue !== null) {
        window.localStorage.setItem(key, guestValue);
        window.localStorage.removeItem(guestKey);
        return JSON.parse(guestValue);
      }
    }
    return null;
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
