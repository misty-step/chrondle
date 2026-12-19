import { beforeEach, describe, expect, it } from "vitest";
import { claimGuestDrafts, draftKey, readDraft, saveDraft } from "../edition";

describe("guest draft continuity across sign-in", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("moves guest Classic .closer and .clues drafts to the signed-in player namespace", () => {
    const guestCloserKey = draftKey("classic", "puzzle_59", null) + ".closer";
    const guestCluesKey = draftKey("classic", "puzzle_59", null) + ".clues";
    const trail = {
      version: 1,
      text: "",
      era: "AD",
      clue: 1,
      misses: [
        { year: 1900, clue: 0 },
        { year: 1000, clue: 0 },
      ],
    };

    saveDraft(guestCloserKey, trail);
    saveDraft(guestCluesKey, { open: 2 });

    const moved = claimGuestDrafts("convex_user_42");
    expect(moved).toBe(2);

    const playerCloserKey = draftKey("classic", "puzzle_59", "convex_user_42") + ".closer";
    const playerCluesKey = draftKey("classic", "puzzle_59", "convex_user_42") + ".clues";
    expect(readDraft(playerCloserKey)).toEqual(trail);
    expect(readDraft(playerCluesKey)).toEqual({ open: 2 });
    expect(window.localStorage.getItem(guestCloserKey)).toBeNull();
    expect(window.localStorage.getItem(guestCluesKey)).toBeNull();
  });

  it("adopts a guest draft lazily via readDraft if Closer renders before claimGuestDrafts", () => {
    const guestCloserKey = draftKey("classic", "puzzle_60", null) + ".closer";
    const playerCloserKey = draftKey("classic", "puzzle_60", "convex_user_77") + ".closer";
    const trail = {
      version: 1,
      text: "1776",
      era: "AD",
      clue: 0,
      misses: [{ year: 1800, clue: 0 }],
    };

    saveDraft(guestCloserKey, trail);
    expect(readDraft(playerCloserKey)).toEqual(trail);
    expect(window.localStorage.getItem(guestCloserKey)).toBeNull();
    expect(window.localStorage.getItem(playerCloserKey)).not.toBeNull();
  });

  it("never overwrites an existing signed-in player draft when claiming guest drafts", () => {
    const guestCloserKey = draftKey("classic", "puzzle_61", null) + ".closer";
    const playerCloserKey = draftKey("classic", "puzzle_61", "convex_user_99") + ".closer";
    const guestTrail = {
      version: 1,
      text: "",
      era: "AD",
      clue: 0,
      misses: [{ year: 1500, clue: 0 }],
    };
    const existingTrail = {
      version: 1,
      text: "",
      era: "AD",
      clue: 2,
      misses: [{ year: 1969, clue: 1 }],
    };

    saveDraft(guestCloserKey, guestTrail);
    saveDraft(playerCloserKey, existingTrail);

    expect(claimGuestDrafts("convex_user_99")).toBe(0);
    expect(readDraft(playerCloserKey)).toEqual(existingTrail);
    expect(window.localStorage.getItem(guestCloserKey)).toBeNull();
  });
});
