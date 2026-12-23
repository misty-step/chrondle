import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { convexTest } from "convex-test";
import { getFunctionName } from "convex/server";
import { useCallback, useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../../../convex/schema";
import { modules } from "../../../convex/test.setup";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { UserCreationProvider } from "@/components/UserCreationProvider";
import { arrangements, type Placement } from "@/lib/order/placements";
import { getStorageKey, pruneStaleSessions, readSession } from "../lib/orderSessionHelpers";
import { useOrderGame } from "../useOrderGame";

/**
 * Real game hook + real sign-in provider + real localStorage + real Convex
 * functions on an in-memory backend. Only the session and the socket are stand-ins.
 */
type Call = (name: string, args: unknown) => Promise<unknown>;
const wire = vi.hoisted(() => ({
  signedIn: false,
  query: (async () => undefined) as Call,
  mutate: (async () => undefined) as Call,
  listeners: new Set<() => void>(),
}));
vi.mock("@/lib/auth/client", () => ({
  useAppAuth: () => ({
    isLoaded: true,
    isSignedIn: wire.signedIn,
    user: wire.signedIn ? { id: "player" } : null,
  }),
}));
vi.mock("convex/react", () => {
  const client = {
    query: (ref: never, args: unknown) => wire.query(getFunctionName(ref), args),
  };
  return {
    useConvex: () => client,
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: wire.signedIn }),
    // Stable between renders, like the real one.
    useMutation: (ref: never) => {
      const name = getFunctionName(ref);
      return useCallback((args: unknown) => wire.mutate(name, args), [name]);
    },
    useQuery: (ref: never, args: unknown) => {
      const key = args === "skip" ? null : JSON.stringify([getFunctionName(ref), args]);
      const [answer, setAnswer] = useState<{ key: string; value: unknown } | null>(null);
      useEffect(() => {
        if (!key) return;
        const [name, parsed] = JSON.parse(key);
        const load = () => void wire.query(name, parsed).then((value) => setAnswer({ key, value }));
        load();
        wire.listeners.add(load);
        return () => void wire.listeners.delete(load);
      }, [key]);
      return key && answer?.key === key ? answer.value : undefined;
    },
  };
});

const EVENTS = [1914, 1776, 1861, 1789, 1848, 1815].map((year, i) => ({
  id: `event${i}`,
  year,
  text: `Synthetic ${year}`,
}));
const PERFECT = [0, 1, 1, 2, 2]; // where each next event belongs
const CLUMSY = [1, 1, 1, 2, 2];
const moves = (slots: number[], at: number): Placement[] =>
  slots.map((slot, i) => ({ slot, timestamp: at + i }));

/** In-memory ids do not look like production ones, so translate at the socket. */
const PUZZLE = "p".repeat(32) as Id<"orderPuzzles">;
const PLAYER = "u".repeat(32) as Id<"users">;

async function backend() {
  const base = convexTest(schema, modules);
  const server = base.withIdentity({ subject: "player" });
  await server.mutation(api.users.getOrCreateCurrentUser, {});
  const { userId, puzzle } = await server.run(async (ctx) => {
    const id = await ctx.db.insert("orderPuzzles", {
      puzzleNumber: 1,
      date: "2026-12-22",
      events: EVENTS,
      seed: "1",
      updatedAt: 1,
    });
    return {
      userId: (await ctx.db.query("users").first())!._id,
      puzzle: (await ctx.db.get(id))!,
    };
  });
  const swap = (value: unknown, pairs: [string, string][]) =>
    value === undefined
      ? undefined
      : JSON.parse(pairs.reduce((s, [a, b]) => s.replaceAll(a, b), JSON.stringify(value)));
  const inward = (v: unknown) => swap(v, [[PUZZLE, puzzle._id], [PLAYER, userId]]); // prettier-ignore
  const outward = (v: unknown) => swap(v, [[puzzle._id, PUZZLE], [userId, PLAYER]]); // prettier-ignore
  const find = (name: string) => {
    const [file, fn] = name.split(":");
    return (api as any)[file][fn];
  };
  return {
    base,
    server,
    userId,
    puzzleId: puzzle._id,
    puzzle: outward(puzzle),
    query: (async (name, args) =>
      outward((await server.query(find(name), inward(args))) ?? null)) as Call,
    mutate: (async (name, args) => {
      const result = await server.mutation(find(name), inward(args));
      wire.listeners.forEach((load) => load());
      return outward(result);
    }) as Call,
    plays: () => server.run((ctx) => ctx.db.query("orderPlays").collect()),
  };
}

describe("signing in never costs a finished Order game", () => {
  let app: Awaited<ReturnType<typeof backend>>;
  const open = () =>
    renderHook(() => useOrderGame(1, app.puzzle), { wrapper: UserCreationProvider });
  type View = ReturnType<typeof open>;
  const status = (view: View) => view.result.current.gameState.status;
  const shownAttempts = (view: View) => {
    const state = view.result.current.gameState;
    return state.status === "completed" ? state.attempts : null;
  };
  const session = (signedIn: boolean, view?: View) => {
    wire.signedIn = signedIn;
    view?.rerender();
  };
  const finish = async (view: View, slots: number[], at = 1000) => {
    await waitFor(() => expect(status(view)).toBe("ready"));
    await act(async () => {
      expect(await view.result.current.finish(moves(slots, at))).toBe(true);
    });
  };
  const submitted = (slots: number[], at = 1000) => arrangements(EVENTS, moves(slots, at));

  beforeEach(async () => {
    localStorage.clear();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    app = await backend();
    wire.signedIn = false;
    wire.query = app.query;
    wire.mutate = app.mutate;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("stays finished on this device and on the next one", async () => {
    const view = open();
    await finish(view, CLUMSY);
    session(true, view);
    await waitFor(async () => expect(await app.plays()).toHaveLength(1));
    await waitFor(() => expect(shownAttempts(view)).toEqual(submitted(CLUMSY)));
    await waitFor(() => expect(readSession(PUZZLE, [])).toBeNull());
    view.unmount();

    localStorage.clear(); // another device
    const other = open();
    await waitFor(() => expect(shownAttempts(other)).toEqual(submitted(CLUMSY)));
  });

  it("answer lost after the server saved: the next visit adds nothing and tidies up", async () => {
    const view = open();
    await finish(view, PERFECT);
    wire.mutate = async (name, args) => {
      await app.mutate(name, args);
      throw new Error("connection lost");
    };
    session(true, view);
    await waitFor(async () => expect(await app.plays()).toHaveLength(1));
    expect(readSession(PUZZLE, [])?.completedAt).toEqual(expect.any(Number));
    view.unmount();

    wire.mutate = app.mutate;
    const again = open();
    await waitFor(() => expect(readSession(PUZZLE, [])).toBeNull());
    expect(await app.plays()).toHaveLength(1);
    expect(shownAttempts(again)).toEqual(submitted(PERFECT));
  });

  it("request never arrived: still shown as finished, and sent on the next visit", async () => {
    const view = open();
    await finish(view, PERFECT);
    wire.mutate = async () => {
      throw new Error("connection lost");
    };
    session(true, view);
    await waitFor(() => expect(status(view)).toBe("completed"));
    view.unmount();
    expect(await app.plays()).toHaveLength(0);

    wire.mutate = app.mutate;
    open();
    await waitFor(async () => expect(await app.plays()).toHaveLength(1));
  });

  it("finished on both sides: the account's result stands and the device keeps its own", async () => {
    session(true);
    const first = open();
    await finish(first, PERFECT, 500);
    first.unmount();
    session(false);
    const guest = open();
    await finish(guest, CLUMSY, 9000);
    const sent: Promise<unknown>[] = [];
    wire.mutate = (name, args) => {
      const answer = app.mutate(name, args);
      if (name.endsWith("submitOrderPlay")) sent.push(answer);
      return answer;
    };
    session(true, guest);
    await waitFor(() => expect(sent).toHaveLength(1));
    await act(async () => void (await sent[0]));
    await waitFor(() => expect(shownAttempts(guest)).toEqual(submitted(PERFECT, 500)));
    expect(sent).toHaveLength(1);
    const plays = await app.plays();
    expect(plays).toHaveLength(1);
    expect(plays[0].attempts).toEqual(submitted(PERFECT, 500));
    expect(readSession(PUZZLE, [])?.attempts).toEqual(submitted(CLUMSY, 9000));
  });

  it("a finished guest game is not thrown away for being old", async () => {
    const view = open();
    await finish(view, PERFECT);
    view.unmount();
    const key = getStorageKey(PUZZLE);
    const saved = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...saved, updatedAt: 1 }));
    pruneStaleSessions();
    expect(readSession(PUZZLE, [])?.completedAt).toEqual(expect.any(Number));
  });

  it("played games follow a passkey-only account to the recovered email account", async () => {
    const { base, server, userId, puzzleId } = app;
    const legacyId = await server.run(async (ctx) => {
      await ctx.db.patch(userId, { email: "x@passkey.invalid" });
      const puzzle = (date: string) =>
        ctx.db.insert("puzzles", {
          puzzleNumber: 1,
          date,
          targetYear: 2000,
          events: ["Synthetic"],
          playCount: 0,
          avgGuesses: 0,
          updatedAt: 1,
        });
      const legacyId = await ctx.db.insert("users", {
        clerkId: "legacy",
        email: "returning@example.com",
        currentStreak: 0,
        longestStreak: 0,
        totalPlays: 84,
        perfectGames: 0,
        updatedAt: 1,
      });
      const play = async (user: Id<"users">, date: string, totalScore: number, done = true) =>
        ctx.db.insert("plays", {
          userId: user,
          puzzleId: await puzzle(date),
          totalScore,
          completedAt: done ? 1 : undefined,
          updatedAt: 1,
        });
      await play(userId, "2026-12-20", 70); // only on the passkey account
      const both = await play(legacyId, "2026-12-21", 90);
      const half = await play(legacyId, "2026-12-22", 0, false);
      for (const [row, totalScore] of [
        [both, 10],
        [half, 60],
      ] as const)
        // prettier-ignore
        await ctx.db.insert("plays", {
          userId,
          puzzleId: (await ctx.db.get(row))!.puzzleId,
          totalScore,
          completedAt: 1,
          updatedAt: 1,
        });
      return legacyId;
    });
    await server.mutation(api.orderPuzzles.submitOrderPlay, {
      puzzleId,
      userId,
      ordering: submitted(PERFECT).at(-1)!.ordering,
      attempts: submitted(PERFECT),
      score: { attempts: 6 },
    });
    const verified = base.withIdentity({
      subject: "player",
      email: "returning@example.com",
      emailVerified: true,
    });
    const recovered = await verified.mutation(api.users.getOrCreateCurrentUser, {});
    expect(recovered._id).toBe(legacyId);
    const classic = await server.run((ctx) => ctx.db.query("plays").collect());
    const scores = (id: Id<"users">) =>
      classic.filter((p) => p.userId === id && p.completedAt).map((p) => p.totalScore ?? 0);
    expect(scores(legacyId).sort()).toEqual([60, 70, 90]);
    expect(
      (await verified.query(api.orderPlays.getOrderPlay, { userId: legacyId, puzzleId }))?.attempts,
    ).toEqual(submitted(PERFECT));
    // Nothing is deleted: the replaced rows stay on the superseded account.
    expect(classic).toHaveLength(5);
  });
});
