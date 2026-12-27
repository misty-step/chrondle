import { projectClassicSessionState, submitClassicGuess } from "@/lib/headless/classicEngine";
import { getHeadlessStore } from "@/lib/headless/puzzleStore";
import { handleHeadlessError } from "@/lib/headless/routeHelpers";
import { signSessionToken, verifySessionToken } from "@/lib/headless/token";
import {
  extractSessionToken,
  headlessError,
  headlessJson,
  parseGuessYearInput,
  parseOptionalJsonObject,
} from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const parsedBody = await parseOptionalJsonObject(request);
    if (!parsedBody.ok) return parsedBody.response;
    const body = parsedBody.value;

    const rawToken = extractSessionToken(request, body);
    const session = await verifySessionToken(rawToken, "classic");
    if (!session) {
      return headlessError(
        401,
        "INVALID_SESSION_TOKEN",
        "Provide a valid Classic session token via X-Chrondle-Session header or sessionToken field.",
      );
    }

    const parsedYear = parseGuessYearInput(body);
    if (!parsedYear.ok) {
      return headlessError(
        parsedYear.status,
        parsedYear.code,
        parsedYear.message,
        parsedYear.details,
      );
    }

    const store = getHeadlessStore();
    const puzzle = await store.getClassicPuzzleByNumber(session.puzzleNumber);
    if (!puzzle || puzzle.id !== session.puzzleId) {
      return headlessError(
        404,
        "PUZZLE_NOT_FOUND",
        "The puzzle referenced by this session was not found.",
      );
    }

    const { session: nextSession, feedback } = submitClassicGuess(puzzle, session, parsedYear.year);
    const sessionToken = await signSessionToken(nextSession);
    const state = projectClassicSessionState(puzzle, nextSession);

    if (state.isComplete) {
      const persisted = await store.persistClassicCompletion(request.headers, {
        puzzle,
        localDate: session.localDate,
        guesses: nextSession.guesses.map((entry) => entry.year),
        won: state.hasWon,
        cluesUsed: nextSession.cluesRevealed,
      });

      return headlessJson(
        {
          sessionToken,
          feedback,
          state,
          persisted: persisted.persisted,
          ...(persisted.stats !== undefined ? { stats: persisted.stats } : {}),
        },
        { status: 200, cacheControl: "no-store" },
      );
    }

    return headlessJson(
      { sessionToken, feedback, state },
      { status: 200, cacheControl: "no-store" },
    );
  } catch (error) {
    return handleHeadlessError(error);
  }
}
