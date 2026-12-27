// @vitest-environment node
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../../../../convex/schema";
import { modules } from "../../../../convex/test.setup";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { POST as startClassicSession } from "@/app/(app)/api/v1/games/classic/sessions/route";
import { POST as submitClassicGuess } from "@/app/(app)/api/v1/games/classic/sessions/guess/route";
import { POST as startOrder } from "@/app/(app)/api/v1/games/order/sessions/route";
import { POST as place } from "@/app/(app)/api/v1/games/order/sessions/place/route";
import { GET as getMe } from "@/app/(app)/api/v1/me/route";
import { deriveDailyModeStatus } from "@/lib/todayModeStatus";
import { setHeadlessStoreForTesting } from "../puzzleStore";
import type { PlayerStatsSnapshot } from "../types";

const { mockGetServerSession, mockGetConvexClient, mockAuthenticateConvexClient } = vi.hoisted(
  () => ({
    mockGetServerSession: vi.fn(),
    mockGetConvexClient: vi.fn(),
    mockAuthenticateConvexClient: vi.fn(),
  }),
);

vi.mock("@/lib/auth/server", () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock("@/lib/convexServer", async () => {
  const actual = await vi.importActual<typeof import("@/lib/convexServer")>("@/lib/convexServer");
  return {
    ...actual,
    getConvexClient: mockGetConvexClient,
  };
});

vi.mock("@/lib/convexAuth", () => ({
  authenticateConvexClient: mockAuthenticateConvexClient,
}));

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

describe("Headless persistence with real Convex mutations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setHeadlessStoreForTesting(null);
    vi.stubEnv("BETTER_AUTH_SECRET", "chrondle-headless-persistence-test-secret-9876543210");
  });

  afterEach(() => {
    setHeadlessStoreForTesting(null);
    vi.unstubAllEnvs();
  });

  it("preserves the player day across signed numbered Order turns", async () => {
    const t = convexTest(schema, modules);
    const today = todayUtc();
    const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
    const subject = "order_session_player";
    const authed = t.withIdentity({ subject });
    mockGetServerSession.mockResolvedValue({ session: { userId: subject }, user: { id: subject } });
    mockAuthenticateConvexClient.mockResolvedValue(undefined);
    mockGetConvexClient.mockReturnValue({
      query: (fn: never, args: never) => authed.query(fn, args),
      mutation: (fn: never, args: never) => authed.mutation(fn, args),
    });
    const url = "https://chrondle.app/api/v1/games/order/sessions";
    for (const [i, date] of [yesterday, today].entries()) {
      const puzzleNumber = i + 1;
      await t.run((ctx) =>
        ctx.db.insert("orderPuzzles", {
          date,
          puzzleNumber,
          seed: "sample",
          updatedAt: Date.now(),
          events: Array.from({ length: 6 }, (_, j) => ({
            id: String(j),
            year: 1500 + j,
            text: "Story " + j,
          })),
        }),
      );
      let response = await startOrder(
        new Request(url, { method: "POST", body: JSON.stringify({ puzzleNumber, date: today }) }),
      );
      expect(response.status).toBe(201);
      let result = await response.json();
      for (let turn = 0; turn < 5; turn++) {
        response = await place(
          new Request(url + "/place", {
            method: "POST",
            headers: { "X-Chrondle-Session": result.sessionToken },
            body: JSON.stringify({ slot: 0 }),
          }),
        );
        expect(response.status).toBe(200);
        result = await response.json();
      }
      expect(result).toMatchObject({
        persisted: true,
        stats: { currentStreak: i, completedOrderCount: i + 1 },
      });
    }
  });

  it.each([1, 2, 3, 4, 5, undefined])("counts a Classic loss once (limit %s)", async (limit) => {
    const t = convexTest(schema, modules);
    const today = todayUtc();
    const subject = "user_headless_loss_1";

    let puzzleId!: Id<"puzzles">;
    await t.run(async (ctx) => {
      puzzleId = await ctx.db.insert("puzzles", {
        puzzleNumber: 401,
        date: today,
        targetYear: 1969,
        events: [
          "Clue 1 for 1969",
          "Clue 2 for 1969",
          "Clue 3 for 1969",
          "Clue 4 for 1969",
          "Clue 5 for 1969",
          "Clue 6 for 1969",
        ],
        playCount: 0,
        avgGuesses: 0,
        updatedAt: Date.now(),
      });
    });

    const authed = t.withIdentity({ subject, email: "loss@example.com" });
    mockGetServerSession.mockResolvedValue({
      user: {
        id: subject,
        email: "loss@example.com",
        displayEmail: "loss@example.com",
        emailVerified: true,
        name: "Loss Tester",
        role: "user",
        isAdmin: false,
        createdAt: new Date().toISOString(),
      },
      session: {
        id: "sess_loss_1",
        userId: subject,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      },
    });
    mockAuthenticateConvexClient.mockResolvedValue(undefined);
    mockGetConvexClient.mockReturnValue({
      query: (fn: unknown, args: unknown) => authed.query(fn as never, args as never),
      mutation: (fn: unknown, args: unknown) => authed.mutation(fn as never, args as never),
    });

    const startRes = await startClassicSession(
      new Request("https://chrondle.app/api/v1/games/classic/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: today, maxAttempts: limit }),
      }),
    );
    expect(startRes.status).toBe(201);
    let { sessionToken: token } = (await startRes.json()) as { sessionToken: string };

    let finalBody: {
      persisted?: boolean;
      stats?: PlayerStatsSnapshot | null;
      state: { status: string; isComplete: boolean; hasWon: boolean };
    } | null = null;

    const misses = [1800, 1850, 1900, 1920, 1940, 1950].slice(0, limit);
    let lastRequest!: Request;
    for (const year of misses) {
      lastRequest = new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year }),
      });
      const res = await submitClassicGuess(lastRequest.clone());
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        sessionToken: string;
        persisted?: boolean;
        stats?: PlayerStatsSnapshot | null;
        state: { status: string; isComplete: boolean; hasWon: boolean };
      };
      token = body.sessionToken;
      finalBody = body;
    }

    expect(finalBody?.state).toMatchObject({ status: "lost", isComplete: true, hasWon: false });
    expect(finalBody?.persisted).toBe(true);
    const expectedStats = {
      totalPlays: 1,
      completedClassicCount: 1,
      perfectGames: 0,
      currentStreak: 0,
    };
    const me = await getMe(new Request("https://chrondle.app/api/v1/me"));
    expect(await me.json()).toMatchObject({ authenticated: true, stats: expectedStats });
    expect(finalBody?.stats).toMatchObject(expectedStats);

    const retry = await submitClassicGuess(lastRequest);
    expect(await retry.json()).toMatchObject({ persisted: false, stats: expectedStats });

    // Verify what the web home screen's useTodayModeStatus() reads from Convex
    const convexUser = await authed.query(api.users.getCurrentUser, {});
    expect(convexUser?._id).toBeDefined();
    const serverPlay = await authed.query(api.puzzles.getUserPlay, {
      userId: convexUser!._id,
      puzzleId,
    });
    expect(serverPlay).not.toBeNull();
    expect(serverPlay?.completedAt).toBeTypeOf("number");
    expect(serverPlay?.ranges?.map((range) => range.start)).toEqual(misses);
    const puzzle = await authed.query(api.puzzles.getPuzzleById, { puzzleId });
    expect(puzzle).toMatchObject({ playCount: 1, avgGuesses: misses.length });

    const homeStatus = deriveDailyModeStatus({
      puzzleId,
      isAuthenticated: true,
      serverCompleted: serverPlay?.completedAt != null,
      localCompleted: false,
    });
    expect(homeStatus).toBe("done");
  });

  it("records totalPlays: 1 on a signed-in player's first win and reflects it in /api/v1/me", async () => {
    const t = convexTest(schema, modules);
    const today = todayUtc();
    const subject = "user_headless_win_1";

    let puzzleId!: Id<"puzzles">;
    await t.run(async (ctx) => {
      puzzleId = await ctx.db.insert("puzzles", {
        puzzleNumber: 402,
        date: today,
        targetYear: 1969,
        events: [
          "Clue 1 for 1969",
          "Clue 2 for 1969",
          "Clue 3 for 1969",
          "Clue 4 for 1969",
          "Clue 5 for 1969",
          "Clue 6 for 1969",
        ],
        playCount: 0,
        avgGuesses: 0,
        updatedAt: Date.now(),
      });
    });

    const authed = t.withIdentity({ subject, email: "win@example.com" });
    mockGetServerSession.mockResolvedValue({
      user: {
        id: subject,
        email: "win@example.com",
        displayEmail: "win@example.com",
        emailVerified: true,
        name: "Win Tester",
        role: "user",
        isAdmin: false,
        createdAt: new Date().toISOString(),
      },
      session: {
        id: "sess_win_1",
        userId: subject,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      },
    });
    mockAuthenticateConvexClient.mockResolvedValue(undefined);
    mockGetConvexClient.mockReturnValue({
      query: (fn: unknown, args: unknown) => authed.query(fn as never, args as never),
      mutation: (fn: unknown, args: unknown) => authed.mutation(fn as never, args as never),
    });

    const startRes = await startClassicSession(
      new Request("https://chrondle.app/api/v1/games/classic/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: today }),
      }),
    );
    expect(startRes.status).toBe(201);
    const { sessionToken } = (await startRes.json()) as { sessionToken: string };

    const winRes = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": sessionToken },
        body: JSON.stringify({ year: 1969 }),
      }),
    );
    expect(winRes.status).toBe(200);
    const winBody = (await winRes.json()) as {
      persisted: boolean;
      stats: PlayerStatsSnapshot;
      state: { status: string; hasWon: boolean };
    };
    expect(winBody.state).toMatchObject({ status: "won", hasWon: true });
    expect(winBody.persisted).toBe(true);
    expect(winBody.stats.totalPlays).toBe(1);
    expect(winBody.stats.perfectGames).toBe(1);
    expect(winBody.stats.completedClassicCount).toBe(1);
    expect(winBody.stats.currentStreak).toBe(1);
    expect(winBody.stats.completionRate).toBe(100);

    const meRes = await getMe(new Request("https://chrondle.app/api/v1/me"));
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as {
      authenticated: boolean;
      stats: PlayerStatsSnapshot;
    };
    expect(meBody.authenticated).toBe(true);
    expect(meBody.stats.totalPlays).toBe(1);
    expect(meBody.stats.perfectGames).toBe(1);
    expect(meBody.stats.completedClassicCount).toBe(1);
    expect(meBody.stats.currentStreak).toBe(1);

    const convexUser = await authed.query(api.users.getCurrentUser, {});
    const serverPlay = await authed.query(api.puzzles.getUserPlay, {
      userId: convexUser!._id,
      puzzleId,
    });
    expect(
      deriveDailyModeStatus({
        puzzleId,
        isAuthenticated: true,
        serverCompleted: serverPlay?.completedAt != null,
        localCompleted: false,
      }),
    ).toBe("done");
  });

  it("matches web Closer and headless API stats (totalPlays: 1, perfectGames: 0) when missing once and winning on the second guess", async () => {
    const t = convexTest(schema, modules);
    const today = todayUtc();
    const puzzleId = await t.run((ctx) =>
      ctx.db.insert("puzzles", {
        puzzleNumber: 3,
        date: today,
        targetYear: 1969,
        events: ["Clue 1", "Clue 2", "Clue 3", "Clue 4", "Clue 5", "Clue 6"],
        playCount: 0,
        avgGuesses: 0,
        updatedAt: Date.now(),
      }),
    );

    // Player A: misses once then wins on guess 2 through the headless API
    const apiAuthed = t.withIdentity({ subject: "two_guess_api_user" });
    mockGetServerSession.mockResolvedValue({
      session: { id: "sess_api_2", userId: "two_guess_api_user" },
      user: {
        id: "two_guess_api_user",
        name: "API Player",
        email: "api2@example.com",
        role: "user",
      },
    });
    mockAuthenticateConvexClient.mockResolvedValue(undefined);
    mockGetConvexClient.mockReturnValue({
      query: (fn: unknown, args: unknown) => apiAuthed.query(fn as never, args as never),
      mutation: (fn: unknown, args: unknown) => apiAuthed.mutation(fn as never, args as never),
    });

    const startRes = await startClassicSession(
      new Request("https://chrondle.app/api/v1/games/classic/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: today }),
      }),
    );
    expect(startRes.status).toBe(201);
    const { sessionToken } = (await startRes.json()) as { sessionToken: string };

    const missRes = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": sessionToken },
        body: JSON.stringify({ year: 1900 }),
      }),
    );
    expect(missRes.status).toBe(200);
    const missBody = (await missRes.json()) as { sessionToken: string };

    const winRes = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Chrondle-Session": missBody.sessionToken,
        },
        body: JSON.stringify({ year: 1969 }),
      }),
    );
    expect(winRes.status).toBe(200);
    const winBody = (await winRes.json()) as { persisted: boolean; stats: PlayerStatsSnapshot };
    expect(winBody.persisted).toBe(true);
    expect(winBody.stats.totalPlays).toBe(1);
    expect(winBody.stats.perfectGames).toBe(0);

    // Player B: same miss + win through web Closer submitRange(guessCount: 2)
    const webAuthed = t.withIdentity({ subject: "two_guess_web_user" });
    await webAuthed.mutation(api.users.getOrCreateCurrentUser, {});
    await webAuthed.mutation(api.puzzles.submitRange, {
      puzzleId,
      start: 1969,
      end: 1969,
      hintsUsed: 0,
      guessCount: 2,
    });

    mockGetServerSession.mockResolvedValue({
      session: { id: "sess_web_2", userId: "two_guess_web_user" },
      user: {
        id: "two_guess_web_user",
        name: "Web Player",
        email: "web2@example.com",
        role: "user",
      },
    });
    mockGetConvexClient.mockReturnValue({
      query: (fn: unknown, args: unknown) => webAuthed.query(fn as never, args as never),
      mutation: (fn: unknown, args: unknown) => webAuthed.mutation(fn as never, args as never),
    });

    const webMeRes = await getMe(new Request("https://chrondle.app/api/v1/me"));
    expect(webMeRes.status).toBe(200);
    const webMeBody = (await webMeRes.json()) as { stats: PlayerStatsSnapshot };
    expect(webMeBody.stats.totalPlays).toBe(1);
    expect(webMeBody.stats.perfectGames).toBe(0);
    expect(webMeBody.stats.currentStreak).toBe(1);
  });
});
