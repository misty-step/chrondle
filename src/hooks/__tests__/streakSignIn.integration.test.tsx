import { act, renderHook, waitFor } from "@testing-library/react";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../../../convex/schema";
import { modules } from "../../../convex/test.setup";
import { api } from "../../../convex/_generated/api";
import { anonymousStreakStorage } from "@/lib/secureStorage";
import { useStreak } from "../useStreak";

/**
 * Real hook + real localStorage + real Convex mutations on an in-memory backend.
 * Only the session and the socket between browser and server are stand-ins.
 */
type Streak = { currentStreak: number; lastCompletedDate?: string };
type Player = Streak & { longestStreak: number };

const wire = vi.hoisted(() => ({
  signedIn: false,
  user: null as unknown,
  merge: async (_args: unknown): Promise<unknown> => undefined,
}));
vi.mock("@/lib/auth/client", () => ({
  useAppAuth: () => ({
    isLoaded: true,
    isSignedIn: wire.signedIn,
    user: wire.signedIn ? { id: "player" } : null,
  }),
}));
vi.mock("convex/react", () => ({
  useQuery: (_ref: unknown, args: unknown) => (args === "skip" ? undefined : wire.user),
  useMutation: () => (args: unknown) => wire.merge(args),
}));

function backend() {
  const base = convexTest(schema, modules);
  const server = base.withIdentity({ subject: "player" });
  const read = async () => (await server.query(api.users.getCurrentUser, {})) as Player | null;
  const merge = async (args: unknown) => {
    const result = await server.mutation(
      api.users.mergeAnonymousStreak,
      args as { anonymousStreak: number; anonymousLastCompletedDate: string },
    );
    wire.user = await read();
    return result;
  };
  return {
    base,
    server,
    read,
    merge,
    async account(streak: Partial<Player> = {}) {
      await server.mutation(api.users.getOrCreateCurrentUser, {});
      await server.run(async (ctx) => {
        const user = await ctx.db.query("users").first();
        await ctx.db.patch(user!._id, { longestStreak: streak.currentStreak ?? 0, ...streak });
      });
      wire.user = await read();
    },
    async puzzle(date: string) {
      return server.run((ctx) =>
        ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date,
          targetYear: 2000,
          events: ["Synthetic clue"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: 1,
        }),
      );
    },
  };
}

/** Opens the page as a guest, signs in, and waits for the merge to settle. */
async function signIn() {
  wire.signedIn = false;
  const view = renderHook(() => useStreak());
  const merged = vi.spyOn(wire, "merge");
  wire.signedIn = true;
  view.rerender();
  await waitFor(() => expect(merged).toHaveBeenCalled());
  await act(async () => {
    await Promise.allSettled(merged.mock.results.map((call) => call.value));
  });
  merged.mockRestore();
  view.rerender();
  return view;
}

const guest = (currentStreak: number, lastCompletedDate: string) =>
  anonymousStreakStorage.set({ currentStreak, lastCompletedDate });

describe("signing in never costs a streak", () => {
  let app: ReturnType<typeof backend>;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-22T21:00:00Z") });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.clear();
    app = backend();
    wire.merge = app.merge;
    await app.puzzle("2025-07-01"); // the first one ever published
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("morning east of Greenwich: today's local date is still tomorrow in UTC", async () => {
    await app.account();
    guest(12, "2026-12-23"); // 08:00 on the 23rd in Sydney
    const view = await signIn();
    expect(view.result.current.streakData.currentStreak).toBe(12);
    expect(await app.read()).toMatchObject({ currentStreak: 12, lastCompletedDate: "2026-12-23" });
  });

  it("a streak longer than ninety days", async () => {
    await app.account();
    guest(120, "2026-12-22");
    const view = await signIn();
    expect(view.result.current.streakData.currentStreak).toBe(120);
  });

  it("keeps the device copy whenever the server does not take the streak", async () => {
    await app.account();
    guest(5, "2027-03-01"); // device clock months ahead
    await signIn();
    expect(anonymousStreakStorage.get()).toEqual({
      currentStreak: 5,
      lastCompletedDate: "2027-03-01",
    });
  });

  it("a live guest streak survives an old, longer account streak, and grows the next day", async () => {
    await app.account({ currentStreak: 10, lastCompletedDate: "2026-11-01" });
    guest(5, "2026-12-22");
    await signIn();
    expect(await app.read()).toMatchObject({
      currentStreak: 5,
      longestStreak: 10,
      lastCompletedDate: "2026-12-22",
    });
    vi.setSystemTime(new Date("2026-12-23T21:00:00Z"));
    await app.server.mutation(api.puzzles.submitRange, {
      puzzleId: await app.puzzle("2026-12-23"),
      start: 1990,
      end: 2010,
      hintsUsed: 0,
    });
    expect((await app.read())?.currentStreak).toBe(6);
  });

  it("overlapping histories count every day once, whichever side is newer", async () => {
    await app.account({ currentStreak: 5, lastCompletedDate: "2026-12-20" }); // 16–20
    guest(4, "2026-12-22"); // 19–22
    await signIn();
    expect(await app.read()).toMatchObject({ currentStreak: 7, lastCompletedDate: "2026-12-22" });

    guest(3, "2026-12-15"); // 13–15, older and touching
    await signIn();
    expect(await app.read()).toMatchObject({ currentStreak: 10, lastCompletedDate: "2026-12-22" });
  });

  it("answer lost after the server saved: the next visit changes nothing", async () => {
    await app.account({ currentStreak: 3, lastCompletedDate: "2026-12-18" });
    guest(4, "2026-12-22");
    vi.spyOn(console, "error").mockImplementation(() => {});
    wire.merge = async (args) => {
      await app.merge(args);
      throw new Error("connection lost");
    };
    (await signIn()).unmount();
    expect(anonymousStreakStorage.get()?.currentStreak).toBe(4);
    expect((await app.read())?.currentStreak).toBe(7);

    wire.merge = app.merge;
    await signIn();
    expect(await app.read()).toMatchObject({ currentStreak: 7, longestStreak: 7 });
    expect(anonymousStreakStorage.get()).toBeNull();
  });

  it("request lost before the server saw it, then a day is played signed in", async () => {
    await app.account();
    guest(5, "2026-12-21");
    vi.spyOn(console, "error").mockImplementation(() => {});
    wire.merge = async () => {
      throw new Error("connection lost");
    };
    (await signIn()).unmount();
    await app.server.mutation(api.puzzles.submitRange, {
      puzzleId: await app.puzzle("2026-12-22"),
      start: 1990,
      end: 2010,
      hintsUsed: 0,
    });
    wire.merge = app.merge;
    await signIn();
    expect(await app.read()).toMatchObject({ currentStreak: 6, lastCompletedDate: "2026-12-22" });
  });

  it("signing out, playing as a guest and signing in again without a reload", async () => {
    await app.account();
    guest(5, "2026-12-21");
    const view = await signIn();
    wire.signedIn = false;
    view.rerender();
    act(() => void view.result.current.updateStreak(true));
    const played = anonymousStreakStorage.get();
    expect(played?.currentStreak).toBe(1);
    wire.signedIn = true;
    view.rerender();
    await waitFor(async () => expect((await app.read())?.currentStreak).toBe(6));
  });

  it("a day another tab saved while the merge was in flight is merged too, not deleted", async () => {
    await app.account();
    guest(5, "2026-12-21");
    let first = true;
    wire.merge = async (args) => {
      const result = await app.merge(args);
      if (first) guest(6, "2026-12-22");
      first = false;
      return result;
    };
    await signIn();
    await waitFor(async () => expect((await app.read())?.currentStreak).toBe(6));
    await waitFor(() => expect(anonymousStreakStorage.get()).toBeNull());
  });

  it("a puzzle opened before midnight and finished after it counts for its own day", () => {
    guest(5, "2026-12-21");
    wire.signedIn = false;
    vi.setSystemTime(new Date("2026-12-23T00:00:10Z"));
    const { result } = renderHook(() => useStreak());
    act(() => void result.current.updateStreak(true, "2026-12-22"));
    expect(anonymousStreakStorage.get()).toEqual({
      currentStreak: 6,
      lastCompletedDate: "2026-12-22",
    });
    act(() => void result.current.updateStreak(true, "2026-12-23"));
    expect(anonymousStreakStorage.get()?.currentStreak).toBe(7);
    // Westward across the date line: an earlier day never rewinds the streak
    act(() => void result.current.updateStreak(true, "2026-12-22"));
    expect(anonymousStreakStorage.get()?.currentStreak).toBe(7);
  });

  it("carries a streak from a passkey-only account to the recovered email account", async () => {
    await app.account({
      currentStreak: 5,
      lastCompletedDate: "2026-12-22",
      email: "x@passkey.invalid",
    } as Partial<Player>);
    await app.server.run((ctx) =>
      ctx.db.insert("users", {
        clerkId: "legacy",
        email: "returning@example.com",
        currentStreak: 19,
        longestStreak: 31,
        lastCompletedDate: "2026-12-17",
        totalPlays: 84,
        perfectGames: 20,
        updatedAt: 1,
      }),
    );
    const verified = app.base.withIdentity({
      subject: "player",
      email: "returning@example.com",
      emailVerified: true,
    });
    const recovered = await verified.mutation(api.users.getOrCreateCurrentUser, {});
    expect(recovered).toMatchObject({
      clerkId: "legacy",
      currentStreak: 24,
      longestStreak: 31,
      lastCompletedDate: "2026-12-22",
    });
  });
});
