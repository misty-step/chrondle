// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GAME_CONFIG } from "@/lib/constants";
import { GET as getRules } from "@/app/(app)/api/v1/rules/route";
import { GET as getMe } from "@/app/(app)/api/v1/me/route";
import { GET as getDailyClassic } from "@/app/(app)/api/v1/puzzles/classic/daily/route";
import { GET as listClassicArchive } from "@/app/(app)/api/v1/puzzles/classic/route";
import { GET as getClassicByNumber } from "@/app/(app)/api/v1/puzzles/classic/[number]/route";
import { POST as startClassicSession } from "@/app/(app)/api/v1/games/classic/sessions/route";
import { GET as getClassicCurrent } from "@/app/(app)/api/v1/games/classic/sessions/current/route";
import { POST as requestClassicHint } from "@/app/(app)/api/v1/games/classic/sessions/hint/route";
import { POST as submitClassicGuess } from "@/app/(app)/api/v1/games/classic/sessions/guess/route";
import { GET as getClassicOutcome } from "@/app/(app)/api/v1/games/classic/sessions/outcome/route";
import { GET as getDailyOrder } from "@/app/(app)/api/v1/puzzles/order/daily/route";
import { GET as listOrderArchive } from "@/app/(app)/api/v1/puzzles/order/route";
import { GET as getOrderByNumber } from "@/app/(app)/api/v1/puzzles/order/[number]/route";
import { POST as startOrderSession } from "@/app/(app)/api/v1/games/order/sessions/route";
import { GET as getOrderCurrent } from "@/app/(app)/api/v1/games/order/sessions/current/route";
import { POST as submitOrderPlace } from "@/app/(app)/api/v1/games/order/sessions/place/route";
import { GET as getOrderOutcome } from "@/app/(app)/api/v1/games/order/sessions/outcome/route";
import { setHeadlessStoreForTesting, type HeadlessStore } from "@/lib/headless/puzzleStore";
import type {
  ClassicPuzzleRecord,
  OrderPuzzleRecord,
  PlayerStatsSnapshot,
} from "@/lib/headless/types";

const TODAY = "2026-12-26";

const CLASSIC_FIXTURES: ClassicPuzzleRecord[] = [
  {
    id: "classic_puzzle_001",
    puzzleNumber: 1,
    date: TODAY,
    targetYear: 1969,
    events: [
      "A crewed spacecraft lands on the Sea of Tranquility.",
      "A massive music festival gathers on a New York dairy farm.",
      "The first message travels across ARPANET between two campuses.",
      "A supersonic passenger airliner makes its maiden test flight in Toulouse.",
      "A beloved children's educational television program premieres on PBS.",
      "The Montreal Expos take the field for their inaugural baseball season.",
    ],
    playCount: 412,
    avgGuesses: 3.1,
    historicalContext: "A watershed year of lunar exploration and global networking.",
  },
  {
    id: "classic_puzzle_002",
    puzzleNumber: 2,
    date: "2026-12-25",
    targetYear: -44,
    events: [
      "A Roman dictator is assassinated in the Theatre of Pompey on the Ides of March.",
      "The Roman Senate names a young grandnephew heir in the dictator's will.",
      "A bright daytime comet appears over Rome during funeral games.",
      "Cicero delivers his first Philippic speech against Mark Antony.",
      "Julius Caesar is declared dictator in perpetuity shortly before spring.",
      "Corinth is refounded as a Roman colony by decree.",
    ],
    playCount: 289,
    avgGuesses: 3.4,
    historicalContext:
      "The collapse of the late Roman Republic accelerated after the Ides of March.",
  },
];

const ORDER_FIXTURES: OrderPuzzleRecord[] = [
  {
    id: "order_puzzle_001",
    puzzleNumber: 1,
    date: TODAY,
    seed: "seed-order-1",
    events: [
      { id: "ev-anchor", year: 1455, text: "Gutenberg completes his movable-type Bible in Mainz." },
      {
        id: "ev-1",
        year: -776,
        text: "The earliest recorded Olympic footrace takes place at Olympia.",
      },
      { id: "ev-2", year: 1789, text: "Parisians storm the Bastille fortress." },
      { id: "ev-3", year: 1066, text: "The Battle of Hastings reshapes the English crown." },
      { id: "ev-4", year: 1969, text: "Apollo 11 touches down on the lunar surface." },
      { id: "ev-5", year: 1903, text: "The Wright Flyer completes powered flight at Kitty Hawk." },
    ],
  },
];

function decodeTokenPayload(token: string): Record<string, unknown> {
  const [, payloadPart] = token.split(".");
  const padded =
    payloadPart.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (payloadPart.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as Record<string, unknown>;
}

function createFixtureStore(options: { authenticated?: boolean } = {}): {
  store: HeadlessStore;
  persistClassicSpy: ReturnType<typeof vi.fn>;
  persistOrderSpy: ReturnType<typeof vi.fn>;
} {
  let stats: PlayerStatsSnapshot = {
    currentStreak: 4,
    longestStreak: 12,
    totalPlays: 20,
    perfectGames: 5,
    completionRate: 95,
    hasArchiveAccess: true,
    completedClassicCount: 14,
    completedOrderCount: 6,
  };

  const persistClassicSpy = vi.fn(async (_headers: Headers, input: { won: boolean }) => {
    if (!options.authenticated) {
      return { persisted: false, reason: "anonymous" };
    }
    stats = {
      ...stats,
      totalPlays: stats.totalPlays + 1,
      currentStreak: input.won ? stats.currentStreak + 1 : 0,
      completedClassicCount: stats.completedClassicCount + 1,
    };
    return { persisted: true, stats };
  });

  const persistOrderSpy = vi.fn(async () => {
    if (!options.authenticated) {
      return { persisted: false, reason: "anonymous" };
    }
    stats = {
      ...stats,
      completedOrderCount: stats.completedOrderCount + 1,
    };
    return { persisted: true, stats };
  });

  const store: HeadlessStore = {
    async getClassicPuzzleByDate(date) {
      return CLASSIC_FIXTURES.find((p) => p.date === date) ?? null;
    },
    async getClassicPuzzleByNumber(puzzleNumber) {
      return CLASSIC_FIXTURES.find((p) => p.puzzleNumber === puzzleNumber) ?? null;
    },
    async listClassicArchive({ page, pageSize, maxDate }) {
      const filtered = maxDate
        ? CLASSIC_FIXTURES.filter((p) => p.date <= maxDate)
        : CLASSIC_FIXTURES;
      const start = (page - 1) * pageSize;
      return {
        puzzles: filtered.slice(start, start + pageSize),
        currentPage: page,
        totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
        totalCount: filtered.length,
      };
    },
    async getOrderPuzzleByDate(date) {
      return ORDER_FIXTURES.find((p) => p.date === date) ?? null;
    },
    async getOrderPuzzleByNumber(puzzleNumber) {
      return ORDER_FIXTURES.find((p) => p.puzzleNumber === puzzleNumber) ?? null;
    },
    async listOrderArchive({ page, pageSize, maxDate }) {
      const filtered = maxDate ? ORDER_FIXTURES.filter((p) => p.date <= maxDate) : ORDER_FIXTURES;
      const start = (page - 1) * pageSize;
      return {
        puzzles: filtered.slice(start, start + pageSize),
        currentPage: page,
        totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
        totalCount: filtered.length,
      };
    },
    async getPlayerProfile() {
      if (!options.authenticated) {
        return { authenticated: false, user: null, stats: null };
      }
      return {
        authenticated: true,
        user: {
          id: "user_headless_1",
          name: "Simulacra Verifier",
          email: "verifier@mistystep.io",
          role: "user",
        },
        stats,
      };
    },
    persistClassicCompletion: persistClassicSpy,
    persistOrderCompletion: persistOrderSpy,
  };

  return { store, persistClassicSpy, persistOrderSpy };
}

describe("Chrondle deterministic headless HTTP JSON game loops", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    const { store } = createFixtureStore({ authenticated: false });
    setHeadlessStoreForTesting(store);
  });

  afterEach(() => {
    setHeadlessStoreForTesting(null);
    vi.useRealTimers();
  });

  it("plays a complete winning Classic AD puzzle purely via HTTP JSON with strict anti-spoiler guarantees", async () => {
    // 1. Rules discovery
    const rulesRes = await getRules();
    expect(rulesRes.status).toBe(200);
    const rules = (await rulesRes.json()) as {
      apiVersion: string;
      yearBounds: { min: number; max: number; excludesZero: boolean };
      classic: { defaultMaxAttempts: number; maxClues: number };
    };
    expect(rules.apiVersion).toBe("1");
    expect(rules.yearBounds.excludesZero).toBe(true);
    expect(rules.classic.defaultMaxAttempts).toBe(6);

    // 2. Fetch daily + archive metadata — answer year must never leak
    const dailyRes = await getDailyClassic(
      new Request(`https://chrondle.app/api/v1/puzzles/classic/daily?date=${TODAY}`),
    );
    expect(dailyRes.status).toBe(200);
    const dailyRaw = await dailyRes.text();
    expect(dailyRaw).not.toContain("1969");
    expect(dailyRaw).not.toContain("targetYear");
    expect(dailyRaw).not.toContain("ARPANET"); // Clue 3 must not leak before reveal

    const archiveRes = await listClassicArchive(
      new Request("https://chrondle.app/api/v1/puzzles/classic?page=1&pageSize=10"),
    );
    expect(archiveRes.status).toBe(200);
    const archiveRaw = await archiveRes.text();
    expect(archiveRaw).not.toContain("1969");
    expect(archiveRaw).not.toContain("-44");
    expect(archiveRaw).not.toContain("targetYear");

    const byNumRes = await getClassicByNumber(
      new Request("https://chrondle.app/api/v1/puzzles/classic/1"),
      { params: Promise.resolve({ number: "1" }) },
    );
    expect(byNumRes.status).toBe(200);
    expect(await byNumRes.text()).not.toContain("1969");

    // 3. Start session with empty body (verifies optional request body works without {})
    const startRes = await startClassicSession(
      new Request("https://chrondle.app/api/v1/games/classic/sessions", {
        method: "POST",
      }),
    );
    expect(startRes.status).toBe(201);
    const startRaw = await startRes.text();
    expect(startRaw).not.toContain("1969");
    expect(startRaw).not.toContain("targetYear");

    const started = JSON.parse(startRaw) as {
      sessionToken: string;
      state: {
        status: string;
        clues: string[];
        hints: { revealed: number; total: number; remaining: number };
        remainingAttempts: number;
        outcome: unknown;
      };
    };

    expect(started.state.status).toBe("in_progress");
    expect(started.state.clues).toHaveLength(1);
    expect(started.state.hints).toEqual({ revealed: 1, total: 6, remaining: 5 });
    expect(started.state.remainingAttempts).toBe(6);
    expect(started.state.outcome).toBeNull();

    // Even decoding the signed token payload must reveal zero spoilers
    const decodedStartToken = decodeTokenPayload(started.sessionToken);
    expect(JSON.stringify(decodedStartToken)).not.toContain("1969");
    expect(decodedStartToken).not.toHaveProperty("targetYear");

    let token = started.sessionToken;

    // 4. Outcome endpoint must refuse while game is in progress
    const lockedOutcomeRes = await getClassicOutcome(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/outcome", {
        headers: { "X-Chrondle-Session": token },
      }),
    );
    expect(lockedOutcomeRes.status).toBe(409);
    const lockedOutcomeRaw = await lockedOutcomeRes.text();
    expect(lockedOutcomeRaw).toContain("GAME_NOT_COMPLETE");
    expect(lockedOutcomeRaw).not.toContain("1969");

    // 5. Reveal clue 2 via header-only empty-body POST
    const hintRes = await requestClassicHint(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/hint", {
        method: "POST",
        headers: { "X-Chrondle-Session": token },
      }),
    );
    expect(hintRes.status).toBe(200);
    const hintRaw = await hintRes.text();
    expect(hintRaw).not.toContain("1969");
    const hintBody = JSON.parse(hintRaw) as {
      sessionToken: string;
      clueNumber: number;
      revealedClue: string;
      state: { clues: string[]; hints: { revealed: number; remaining: number } };
    };
    expect(hintBody.clueNumber).toBe(2);
    expect(hintBody.revealedClue).toContain("music festival");
    expect(hintBody.state.clues).toHaveLength(2);
    expect(hintBody.state.hints).toMatchObject({ revealed: 2, remaining: 4 });
    token = hintBody.sessionToken;

    // 6. Submit too-early guess -> direction: "higher", temporalHint: "later"
    const guess1Res = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year: 1950 }),
      }),
    );
    expect(guess1Res.status).toBe(200);
    const guess1Raw = await guess1Res.text();
    expect(guess1Raw).not.toContain("1969");
    const guess1 = JSON.parse(guess1Raw) as {
      sessionToken: string;
      feedback: { direction: string; temporalHint: string; correct: boolean; cluesUsed: number };
      state: { status: string; remainingAttempts: number; outcome: unknown };
    };
    expect(guess1.feedback).toMatchObject({
      direction: "higher",
      temporalHint: "later",
      correct: false,
      cluesUsed: 2,
    });
    expect(guess1.state.remainingAttempts).toBe(5);
    expect(guess1.state.outcome).toBeNull();
    token = guess1.sessionToken;

    // 7. Submit too-late guess -> direction: "lower", temporalHint: "earlier"
    const guess2Res = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionToken: token, year: 1990 }),
      }),
    );
    expect(guess2Res.status).toBe(200);
    const guess2Raw = await guess2Res.text();
    expect(guess2Raw).not.toContain("1969");
    const guess2 = JSON.parse(guess2Raw) as {
      sessionToken: string;
      feedback: { direction: string; temporalHint: string; correct: boolean };
      state: { remainingAttempts: number };
    };
    expect(guess2.feedback).toMatchObject({
      direction: "lower",
      temporalHint: "earlier",
      correct: false,
    });
    expect(guess2.state.remainingAttempts).toBe(4);
    token = guess2.sessionToken;

    // 8. Inspect active session state via GET /current
    const currentRes = await getClassicCurrent(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/current", {
        headers: { "X-Chrondle-Session": token },
      }),
    );
    expect(currentRes.status).toBe(200);
    const currentRaw = await currentRes.text();
    expect(currentRaw).not.toContain("1969");
    const current = JSON.parse(currentRaw) as {
      state: { attemptsUsed: number; remainingAttempts: number };
    };
    expect(current.state.attemptsUsed).toBe(2);
    expect(current.state.remainingAttempts).toBe(4);

    // 9. Submit exact winning guess -> 1969
    const winRes = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year: 1969 }),
      }),
    );
    expect(winRes.status).toBe(200);
    const winBody = (await winRes.json()) as {
      sessionToken: string;
      feedback: { direction: string; temporalHint: string; correct: boolean };
      state: {
        status: string;
        isComplete: boolean;
        hasWon: boolean;
        remainingAttempts: number;
        outcome: {
          verified: boolean;
          result: string;
          targetYear: number;
          targetYearFormatted: string;
          era: string;
          attemptsUsed: number;
          cluesUsed: number;
          historicalContext: string;
          allClues: string[];
          shareText: string;
        };
      };
    };

    expect(winBody.feedback).toMatchObject({
      direction: "exact",
      temporalHint: "exact",
      correct: true,
    });
    expect(winBody.state.status).toBe("won");
    expect(winBody.state.isComplete).toBe(true);
    expect(winBody.state.hasWon).toBe(true);
    expect(winBody.state.remainingAttempts).toBe(3);
    expect(winBody.state.outcome).toMatchObject({
      verified: true,
      result: "won",
      targetYear: 1969,
      targetYearFormatted: "1969 AD",
      era: "AD",
      attemptsUsed: 3,
      cluesUsed: 2,
    });
    expect(winBody.state.outcome.allClues).toHaveLength(6);
    expect(winBody.state.outcome.shareText).toContain("Chrondle Classic #1");
    expect(winBody.state.outcome.shareText).not.toContain("1969"); // Spoiler-free share!
    token = winBody.sessionToken;

    // 10. Read verified final outcome via GET /outcome
    const outcomeRes = await getClassicOutcome(
      new Request(
        `https://chrondle.app/api/v1/games/classic/sessions/outcome?sessionToken=${encodeURIComponent(token)}`,
      ),
    );
    expect(outcomeRes.status).toBe(200);
    const outcomeBody = (await outcomeRes.json()) as {
      verified: boolean;
      outcome: { targetYear: number; result: string };
    };
    expect(outcomeBody.verified).toBe(true);
    expect(outcomeBody.outcome.result).toBe("won");
    expect(outcomeBody.outcome.targetYear).toBe(1969);

    // 11. Further guesses or hints after completion are rejected
    const afterWinGuess = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year: 1970 }),
      }),
    );
    expect(afterWinGuess.status).toBe(409);
    expect((await afterWinGuess.json()).error.code).toBe("GAME_ALREADY_COMPLETE");
  });

  it("handles BC puzzles with { year, era } and negative signed years accurately", async () => {
    const startRes = await startClassicSession(
      new Request("https://chrondle.app/api/v1/games/classic/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puzzleNumber: 2 }),
      }),
    );
    expect(startRes.status).toBe(201);
    let { sessionToken: token } = (await startRes.json()) as { sessionToken: string };

    // 100 BC (-100) is earlier than 44 BC (-44) -> direction: "higher" ("later")
    const earlyRes = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year: 100, era: "BC" }),
      }),
    );
    expect(earlyRes.status).toBe(200);
    const early = (await earlyRes.json()) as {
      sessionToken: string;
      feedback: { year: number; formattedYear: string; direction: string; temporalHint: string };
    };
    expect(early.feedback).toMatchObject({
      year: -100,
      formattedYear: "100 BC",
      direction: "higher",
      temporalHint: "later",
    });
    token = early.sessionToken;

    // 1 AD (1) is later than 44 BC (-44) -> direction: "lower" ("earlier")
    const lateRes = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year: 1, era: "AD" }),
      }),
    );
    expect(lateRes.status).toBe(200);
    const late = (await lateRes.json()) as {
      sessionToken: string;
      feedback: { year: number; formattedYear: string; direction: string; temporalHint: string };
    };
    expect(late.feedback).toMatchObject({
      year: 1,
      formattedYear: "1 AD",
      direction: "lower",
      temporalHint: "earlier",
    });
    token = late.sessionToken;

    // Exact match: { year: 44, era: "BC" } -> -44
    const winRes = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year: 44, era: "BC" }),
      }),
    );
    expect(winRes.status).toBe(200);
    const won = (await winRes.json()) as {
      state: {
        status: string;
        outcome: { targetYear: number; targetYearFormatted: string; era: string };
      };
    };
    expect(won.state.status).toBe("won");
    expect(won.state.outcome).toMatchObject({
      targetYear: -44,
      targetYearFormatted: "44 BC",
      era: "BC",
    });
  });

  it("plays a complete losing / exhausted Classic puzzle through all 6 attempts and reveals verified outcome only on attempt 6", async () => {
    const startRes = await startClassicSession(
      new Request("https://chrondle.app/api/v1/games/classic/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puzzleNumber: 1 }),
      }),
    );
    expect(startRes.status).toBe(201);
    let { sessionToken: token } = (await startRes.json()) as { sessionToken: string };

    // Exhaust all hints (clues 2..6), then verify 7th hint fails cleanly
    for (let expectedClue = 2; expectedClue <= 6; expectedClue += 1) {
      const hRes = await requestClassicHint(
        new Request("https://chrondle.app/api/v1/games/classic/sessions/hint", {
          method: "POST",
          headers: { "X-Chrondle-Session": token },
        }),
      );
      expect(hRes.status).toBe(200);
      const hBody = (await hRes.json()) as { sessionToken: string; clueNumber: number };
      expect(hBody.clueNumber).toBe(expectedClue);
      token = hBody.sessionToken;
    }

    const extraHintRes = await requestClassicHint(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/hint", {
        method: "POST",
        headers: { "X-Chrondle-Session": token },
      }),
    );
    expect(extraHintRes.status).toBe(409);
    expect((await extraHintRes.json()).error.code).toBe("ALL_CLUES_REVEALED");

    // Submit 6 wrong guesses
    const wrongGuesses = [1800, 1850, 1900, 1950, 1980, 2000];
    let finalBody: Record<string, unknown> = {};

    for (let i = 0; i < wrongGuesses.length; i += 1) {
      const guessRes = await submitClassicGuess(
        new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
          body: JSON.stringify({ year: wrongGuesses[i] }),
        }),
      );
      expect(guessRes.status).toBe(200);
      const raw = await guessRes.text();
      const parsed = JSON.parse(raw) as {
        sessionToken: string;
        state: { status: string; remainingAttempts: number; outcome: unknown };
      };

      if (i < wrongGuesses.length - 1) {
        expect(raw).not.toContain("1969");
        expect(parsed.state.status).toBe("in_progress");
        expect(parsed.state.remainingAttempts).toBe(5 - i);
        expect(parsed.state.outcome).toBeNull();
      } else {
        finalBody = parsed;
      }
      token = parsed.sessionToken;
    }

    const lostState = (
      finalBody as {
        state: {
          status: string;
          isComplete: boolean;
          hasWon: boolean;
          remainingAttempts: number;
          outcome: {
            verified: boolean;
            result: string;
            targetYear: number;
            targetYearFormatted: string;
            shareText: string;
          };
        };
      }
    ).state;

    expect(lostState.status).toBe("lost");
    expect(lostState.isComplete).toBe(true);
    expect(lostState.hasWon).toBe(false);
    expect(lostState.remainingAttempts).toBe(0);
    expect(lostState.outcome).toMatchObject({
      verified: true,
      result: "lost",
      targetYear: 1969,
      targetYearFormatted: "1969 AD",
    });
    expect(lostState.outcome.shareText).not.toContain("1969");

    // 7th guess must be rejected
    const seventhRes = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year: 1969 }),
      }),
    );
    expect(seventhRes.status).toBe(409);
    expect((await seventhRes.json()).error.code).toBe("GAME_ALREADY_COMPLETE");

    // Verified outcome endpoint now succeeds
    const outcomeRes = await getClassicOutcome(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/outcome", {
        headers: { "X-Chrondle-Session": token },
      }),
    );
    expect(outcomeRes.status).toBe(200);
    expect((await outcomeRes.json()).outcome.result).toBe("lost");
  });

  it("enforces invalid year, year-zero, out-of-range, duplicate, date, and token tampering validation", async () => {
    const startRes = await startClassicSession(
      new Request("https://chrondle.app/api/v1/games/classic/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puzzleNumber: 1 }),
      }),
    );
    const { sessionToken: token } = (await startRes.json()) as { sessionToken: string };

    const invalidCases: Array<[Record<string, unknown>, number, string]> = [
      [{ year: 0 }, 400, "YEAR_ZERO_FORBIDDEN"],
      [{ year: 0, era: "BC" }, 400, "YEAR_ZERO_FORBIDDEN"],
      [{ year: 0, era: "AD" }, 400, "YEAR_ZERO_FORBIDDEN"],
      [{ year: -44, era: "AD" }, 400, "INVALID_YEAR"],
      [{ year: 44, era: "XYZ" }, 400, "INVALID_ERA"],
      [{ year: GAME_CONFIG.MIN_YEAR - 1 }, 400, "YEAR_OUT_OF_RANGE"],
      [{ year: GAME_CONFIG.MAX_YEAR + 1 }, 400, "YEAR_OUT_OF_RANGE"],
      [{ year: 1969.5 }, 400, "INVALID_YEAR"],
      [{ year: "1969" }, 400, "INVALID_YEAR"],
      [{}, 400, "INVALID_YEAR"],
    ];

    for (const [payload, expectedStatus, expectedCode] of invalidCases) {
      const res = await submitClassicGuess(
        new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
          body: JSON.stringify(payload),
        }),
      );
      expect(res.status, `Payload ${JSON.stringify(payload)}`).toBe(expectedStatus);
      expect((await res.json()).error.code).toBe(expectedCode);
    }

    // Malformed JSON body
    const badJson = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: "{not-json",
      }),
    );
    expect(badJson.status).toBe(400);
    expect((await badJson.json()).error.code).toBe("INVALID_JSON");

    // Duplicate guess rejection
    const g1 = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year: 1900 }),
      }),
    );
    const { sessionToken: afterG1 } = (await g1.json()) as { sessionToken: string };
    const dup = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": afterG1 },
        body: JSON.stringify({ year: 1900 }),
      }),
    );
    expect(dup.status).toBe(409);
    expect((await dup.json()).error.code).toBe("DUPLICATE_GUESS");

    // Tampered token signature must fail with 401
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}.AAAA${parts[2].slice(4)}`;
    const tamperedRes = await getClassicCurrent(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/current", {
        headers: { "X-Chrondle-Session": tampered },
      }),
    );
    expect(tamperedRes.status).toBe(401);
    expect((await tamperedRes.json()).error.code).toBe("INVALID_SESSION_TOKEN");

    // Invalid and far-future date validation
    const invalidDateRes = await getDailyClassic(
      new Request("https://chrondle.app/api/v1/puzzles/classic/daily?date=2026-02-30"),
    );
    expect(invalidDateRes.status).toBe(400);
    expect((await invalidDateRes.json()).error.code).toBe("INVALID_DATE");

    const futureDateRes = await getDailyClassic(
      new Request("https://chrondle.app/api/v1/puzzles/classic/daily?date=2099-01-01"),
    );
    expect(futureDateRes.status).toBe(400);
    expect((await futureDateRes.json()).error.code).toBe("DATE_OUT_OF_WINDOW");
  });

  it("plays a complete spoiler-free Order puzzle loop purely via HTTP JSON", async () => {
    // 1. Metadata & archive must not leak unplaced event years
    const dailyRes = await getDailyOrder(
      new Request(`https://chrondle.app/api/v1/puzzles/order/daily?date=${TODAY}`),
    );
    expect(dailyRes.status).toBe(200);
    const dailyRaw = await dailyRes.text();
    expect(dailyRaw).toContain("1455"); // Anchor year is intentionally shown
    expect(dailyRaw).not.toContain("-776");
    expect(dailyRaw).not.toContain("1789");
    expect(dailyRaw).not.toContain("1066");
    expect(dailyRaw).not.toContain("1969");
    expect(dailyRaw).not.toContain("1903");

    const archiveRes = await listOrderArchive(
      new Request("https://chrondle.app/api/v1/puzzles/order?page=1&pageSize=10"),
    );
    expect(archiveRes.status).toBe(200);
    expect(await archiveRes.text()).not.toContain("1455");

    const byNumRes = await getOrderByNumber(
      new Request("https://chrondle.app/api/v1/puzzles/order/1"),
      { params: Promise.resolve({ number: "1" }) },
    );
    expect(byNumRes.status).toBe(200);
    expect(await byNumRes.text()).not.toContain("1789");

    // 2. Start Order session (empty body defaults to today)
    const startRes = await startOrderSession(
      new Request("https://chrondle.app/api/v1/games/order/sessions", { method: "POST" }),
    );
    expect(startRes.status).toBe(201);
    const startRaw = await startRes.text();
    expect(startRaw).not.toContain("-776");
    expect(startRaw).not.toContain("1789");
    const started = JSON.parse(startRaw) as {
      sessionToken: string;
      state: {
        currentCard: { id: string; text: string; year?: number };
        validSlots: number[];
        timeline: Array<{ year: number }>;
      };
    };
    expect(started.state.currentCard).toEqual({
      id: "ev-1",
      text: "The earliest recorded Olympic footrace takes place at Olympia.",
    });
    expect(started.state.currentCard.year).toBeUndefined();
    expect(started.state.validSlots).toEqual([0, 1]);

    let token = started.sessionToken;

    // Cross-mode token misuse must fail
    const wrongModeRes = await getClassicCurrent(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/current", {
        headers: { "X-Chrondle-Session": token },
      }),
    );
    expect(wrongModeRes.status).toBe(401);

    // Outcome locked before completion
    const lockedRes = await getOrderOutcome(
      new Request("https://chrondle.app/api/v1/games/order/sessions/outcome", {
        headers: { "X-Chrondle-Session": token },
      }),
    );
    expect(lockedRes.status).toBe(409);

    // Invalid slot rejected
    const badSlotRes = await submitOrderPlace(
      new Request("https://chrondle.app/api/v1/games/order/sessions/place", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ slot: 9 }),
      }),
    );
    expect(badSlotRes.status).toBe(400);
    expect((await badSlotRes.json()).error.code).toBe("INVALID_SLOT");

    // Correct slots for fixture events:
    // Anchor: [1455]
    // R1: -776 -> slot 0 -> [-776, 1455]
    // R2: 1789 -> slot 2 -> [-776, 1455, 1789]
    // R3: 1066 -> slot 1 -> [-776, 1066, 1455, 1789]
    // R4: 1969 -> slot 4 -> [-776, 1066, 1455, 1789, 1969]
    // R5: 1903 -> slot 4 -> [-776, 1066, 1455, 1789, 1903, 1969]
    const slots = [0, 2, 1, 4, 4];
    for (let i = 0; i < slots.length; i += 1) {
      const placeRes = await submitOrderPlace(
        new Request("https://chrondle.app/api/v1/games/order/sessions/place", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
          body: JSON.stringify({ slot: slots[i] }),
        }),
      );
      expect(placeRes.status).toBe(200);
      const body = (await placeRes.json()) as {
        sessionToken: string;
        feedback: { correct: boolean; points: number };
        state: { isComplete: boolean; score: number; maxScore: number };
      };
      expect(body.feedback.correct).toBe(true);
      expect(body.feedback.points).toBe(1);
      token = body.sessionToken;
    }

    const currentRes = await getOrderCurrent(
      new Request("https://chrondle.app/api/v1/games/order/sessions/current", {
        headers: { "X-Chrondle-Session": token },
      }),
    );
    expect(currentRes.status).toBe(200);
    expect((await currentRes.json()).state.isComplete).toBe(true);

    const outcomeRes = await getOrderOutcome(
      new Request("https://chrondle.app/api/v1/games/order/sessions/outcome", {
        headers: { "X-Chrondle-Session": token },
      }),
    );
    expect(outcomeRes.status).toBe(200);
    const outcomeBody = (await outcomeRes.json()) as {
      verified: boolean;
      outcome: {
        score: number;
        maxScore: number;
        timeline: Array<{ year: number }>;
        shareText: string;
      };
    };
    expect(outcomeBody.verified).toBe(true);
    expect(outcomeBody.outcome.score).toBe(5);
    expect(outcomeBody.outcome.maxScore).toBe(5);
    expect(outcomeBody.outcome.timeline.map((e) => e.year)).toEqual([
      -776, 1066, 1455, 1789, 1903, 1969,
    ]);
    expect(outcomeBody.outcome.shareText).not.toContain("1969");
  });

  it("exposes /api/v1/me profile & streak stats and persists authenticated completions", async () => {
    // Anonymous profile
    const anonRes = await getMe(new Request("https://chrondle.app/api/v1/me"));
    expect(anonRes.status).toBe(200);
    expect(await anonRes.json()).toEqual({
      authenticated: false,
      user: null,
      stats: null,
    });

    // Switch to authenticated fixture store
    const { store, persistClassicSpy } = createFixtureStore({ authenticated: true });
    setHeadlessStoreForTesting(store);

    const authRes = await getMe(new Request("https://chrondle.app/api/v1/me"));
    expect(authRes.status).toBe(200);
    const authProfile = (await authRes.json()) as {
      authenticated: boolean;
      user: { id: string };
      stats: PlayerStatsSnapshot;
    };
    expect(authProfile.authenticated).toBe(true);
    expect(authProfile.user.id).toBe("user_headless_1");
    expect(authProfile.stats.currentStreak).toBe(4);

    // Win a Classic puzzle as authenticated player -> persists & increments streak
    const startRes = await startClassicSession(
      new Request("https://chrondle.app/api/v1/games/classic/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puzzleNumber: 1 }),
      }),
    );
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
    };
    expect(persistClassicSpy).toHaveBeenCalledTimes(1);
    expect(winBody.persisted).toBe(true);
    expect(winBody.stats.currentStreak).toBe(5);
    expect(winBody.stats.completedClassicCount).toBe(15);
  });

  it("supports unlimited closer variant (>6 guesses without exhausting) and partial-score Order runs", async () => {
    const startRes = await startClassicSession(
      new Request("https://chrondle.app/api/v1/games/classic/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puzzleNumber: 1, variant: "closer" }),
      }),
    );
    expect(startRes.status).toBe(201);
    let { sessionToken: token, state } = (await startRes.json()) as {
      sessionToken: string;
      state: { variant: string; maxAttempts: number | null; remainingAttempts: number | null };
    };
    expect(state.variant).toBe("closer");
    expect(state.maxAttempts).toBeNull();
    expect(state.remainingAttempts).toBeNull();

    for (const year of [1500, 1600, 1700, 1800, 1900, 1950, 2000]) {
      const res = await submitClassicGuess(
        new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
          body: JSON.stringify({ year }),
        }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        sessionToken: string;
        state: { status: string; remainingAttempts: number | null };
      };
      expect(body.state.status).toBe("in_progress");
      expect(body.state.remainingAttempts).toBeNull();
      token = body.sessionToken;
    }

    const winRes = await submitClassicGuess(
      new Request("https://chrondle.app/api/v1/games/classic/sessions/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chrondle-Session": token },
        body: JSON.stringify({ year: 1969 }),
      }),
    );
    expect(winRes.status).toBe(200);
    const winBody = (await winRes.json()) as {
      state: { status: string; attemptsUsed: number; outcome: { targetYear: number } };
    };
    expect(winBody.state.status).toBe("won");
    expect(winBody.state.attemptsUsed).toBe(8);
    expect(winBody.state.outcome.targetYear).toBe(1969);

    // Partial-score Order run: intentionally place every event at slot 0
    const orderStart = await startOrderSession(
      new Request("https://chrondle.app/api/v1/games/order/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ puzzleNumber: 1 }),
      }),
    );
    let { sessionToken: orderToken } = (await orderStart.json()) as { sessionToken: string };
    let lastOutcome: { score: number; maxScore: number } | null = null;
    for (let i = 0; i < 5; i += 1) {
      const res = await submitOrderPlace(
        new Request("https://chrondle.app/api/v1/games/order/sessions/place", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Chrondle-Session": orderToken },
          body: JSON.stringify({ slot: 0 }),
        }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        sessionToken: string;
        state: { outcome: { score: number; maxScore: number } | null };
      };
      orderToken = body.sessionToken;
      lastOutcome = body.state.outcome;
    }
    expect(lastOutcome).toMatchObject({ score: 1, maxScore: 5 });
  });
});
