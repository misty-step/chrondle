import { projectClassicSessionState, revealClassicHint } from "@/lib/headless/classicEngine";
import { getHeadlessStore } from "@/lib/headless/puzzleStore";
import { handleHeadlessError } from "@/lib/headless/routeHelpers";
import { signSessionToken, verifySessionToken } from "@/lib/headless/token";
import {
  extractSessionToken,
  headlessError,
  headlessJson,
  parseOptionalJsonObject,
} from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const parsedBody = await parseOptionalJsonObject(request);
    if (!parsedBody.ok) return parsedBody.response;

    const rawToken = extractSessionToken(request, parsedBody.value);
    const session = await verifySessionToken(rawToken, "classic");
    if (!session) {
      return headlessError(
        401,
        "INVALID_SESSION_TOKEN",
        "Provide a valid Classic session token via X-Chrondle-Session header or sessionToken field.",
      );
    }

    const puzzle = await getHeadlessStore().getClassicPuzzleByNumber(session.puzzleNumber);
    if (!puzzle || puzzle.id !== session.puzzleId) {
      return headlessError(
        404,
        "PUZZLE_NOT_FOUND",
        "The puzzle referenced by this session was not found.",
      );
    }

    const { session: nextSession, revealedClue, clueNumber } = revealClassicHint(puzzle, session);
    const sessionToken = await signSessionToken(nextSession);
    const state = projectClassicSessionState(puzzle, nextSession);

    return headlessJson(
      { sessionToken, clueNumber, revealedClue, state },
      { status: 200, cacheControl: "no-store" },
    );
  } catch (error) {
    return handleHeadlessError(error);
  }
}
