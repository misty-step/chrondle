import { projectClassicSessionState } from "@/lib/headless/classicEngine";
import { getHeadlessStore } from "@/lib/headless/puzzleStore";
import { handleHeadlessError } from "@/lib/headless/routeHelpers";
import { verifySessionToken } from "@/lib/headless/token";
import { extractSessionToken, headlessError, headlessJson } from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const rawToken = extractSessionToken(request);
    const session = await verifySessionToken(rawToken, "classic");
    if (!session) {
      return headlessError(
        401,
        "INVALID_SESSION_TOKEN",
        "Provide a valid Classic session token via X-Chrondle-Session header or sessionToken query parameter.",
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

    const state = projectClassicSessionState(puzzle, session);
    return headlessJson(
      { sessionToken: rawToken!, state },
      { status: 200, cacheControl: "no-store" },
    );
  } catch (error) {
    return handleHeadlessError(error);
  }
}
