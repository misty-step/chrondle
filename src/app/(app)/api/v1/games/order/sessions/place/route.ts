import { projectOrderSessionState, submitOrderPlacement } from "@/lib/headless/orderEngine";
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
    const body = parsedBody.value;

    const rawToken = extractSessionToken(request, body);
    const session = await verifySessionToken(rawToken, "order");
    if (!session) {
      return headlessError(
        401,
        "INVALID_SESSION_TOKEN",
        "Provide a valid Order session token via X-Chrondle-Session header or sessionToken field.",
      );
    }

    if (typeof body.slot !== "number" || !Number.isSafeInteger(body.slot)) {
      return headlessError(400, "INVALID_SLOT", "Field 'slot' must be an integer.");
    }

    const store = getHeadlessStore();
    const puzzle = await store.getOrderPuzzleByNumber(session.puzzleNumber);
    if (!puzzle || puzzle.id !== session.puzzleId) {
      return headlessError(
        404,
        "PUZZLE_NOT_FOUND",
        "The Order puzzle referenced by this session was not found.",
      );
    }

    const { session: nextSession, feedback } = submitOrderPlacement(puzzle, session, body.slot);
    const sessionToken = await signSessionToken(nextSession);
    const state = projectOrderSessionState(puzzle, nextSession);

    if (state.isComplete) {
      const persisted = await store.persistOrderCompletion(request.headers, {
        puzzle,
        localDate: session.localDate,
        moves: nextSession.moves,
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
