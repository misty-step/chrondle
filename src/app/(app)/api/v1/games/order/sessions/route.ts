import { createOrderSession, projectOrderSessionState } from "@/lib/headless/orderEngine";
import { getHeadlessStore } from "@/lib/headless/puzzleStore";
import { handleHeadlessError } from "@/lib/headless/routeHelpers";
import { signSessionToken } from "@/lib/headless/token";
import {
  getLatestPlayableDateString,
  headlessError,
  headlessJson,
  parseDailyDateInput,
  parseOptionalJsonObject,
} from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const parsedBody = await parseOptionalJsonObject(request);
    if (!parsedBody.ok) return parsedBody.response;
    const body = parsedBody.value;

    const rawDate = body.date;
    if (rawDate !== undefined && typeof rawDate !== "string") {
      return headlessError(400, "INVALID_DATE", "Field 'date' must be a YYYY-MM-DD string.");
    }
    const parsedDate = parseDailyDateInput(rawDate);
    if (!parsedDate.ok) {
      return headlessError(
        parsedDate.status,
        parsedDate.code,
        parsedDate.message,
        parsedDate.details,
      );
    }

    const store = getHeadlessStore();
    let puzzle = null;

    if (body.puzzleNumber !== undefined) {
      if (
        typeof body.puzzleNumber !== "number" ||
        !Number.isSafeInteger(body.puzzleNumber) ||
        body.puzzleNumber < 1
      ) {
        return headlessError(
          400,
          "INVALID_PARAMETER",
          "Field 'puzzleNumber' must be a positive integer.",
        );
      }
      puzzle = await store.getOrderPuzzleByNumber(body.puzzleNumber);
      if (puzzle && puzzle.date > getLatestPlayableDateString()) {
        puzzle = null;
      }
    } else {
      puzzle = await store.getOrderPuzzleByDate(parsedDate.date);
    }

    if (!puzzle) {
      return headlessError(404, "PUZZLE_NOT_FOUND", "Requested Order puzzle was not found.");
    }

    const session = createOrderSession(puzzle);
    // A numbered link selects a puzzle independently of the player's day.
    if (body.puzzleNumber !== undefined) session.localDate = parsedDate.date;
    const sessionToken = await signSessionToken(session);
    const state = projectOrderSessionState(puzzle, session);

    return headlessJson({ sessionToken, state }, { status: 201, cacheControl: "no-store" });
  } catch (error) {
    return handleHeadlessError(error);
  }
}
