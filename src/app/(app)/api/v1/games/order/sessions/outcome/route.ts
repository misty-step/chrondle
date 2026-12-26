import { projectOrderSessionState } from "@/lib/headless/orderEngine";
import { getHeadlessStore } from "@/lib/headless/puzzleStore";
import { handleHeadlessError } from "@/lib/headless/routeHelpers";
import { verifySessionToken } from "@/lib/headless/token";
import { extractSessionToken, headlessError, headlessJson } from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const rawToken = extractSessionToken(request);
    const session = await verifySessionToken(rawToken, "order");
    if (!session) {
      return headlessError(
        401,
        "INVALID_SESSION_TOKEN",
        "Provide a valid Order session token via X-Chrondle-Session header or sessionToken query parameter.",
      );
    }

    if (session.status !== "completed") {
      return headlessError(
        409,
        "GAME_NOT_COMPLETE",
        "Outcome is locked until all events are placed on the timeline.",
        { status: session.status },
      );
    }

    const puzzle = await getHeadlessStore().getOrderPuzzleByNumber(session.puzzleNumber);
    if (!puzzle || puzzle.id !== session.puzzleId) {
      return headlessError(
        404,
        "PUZZLE_NOT_FOUND",
        "The Order puzzle referenced by this session was not found.",
      );
    }

    const state = projectOrderSessionState(puzzle, session);
    return headlessJson(
      {
        verified: true,
        outcome: state.outcome,
        state,
      },
      { status: 200, cacheControl: "no-store" },
    );
  } catch (error) {
    return handleHeadlessError(error);
  }
}
