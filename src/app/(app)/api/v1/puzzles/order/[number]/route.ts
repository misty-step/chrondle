import { projectOrderPuzzleMetadata } from "@/lib/headless/orderEngine";
import { getHeadlessStore } from "@/lib/headless/puzzleStore";
import { handleHeadlessError } from "@/lib/headless/routeHelpers";
import {
  getLatestPlayableDateString,
  headlessError,
  headlessJson,
  parsePositiveIntParam,
} from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ number: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { number: rawNumber } = await context.params;
    const parsedNumber = parsePositiveIntParam(rawNumber, "number", { min: 1 });
    if (!parsedNumber.ok) return parsedNumber.response;

    const puzzle = await getHeadlessStore().getOrderPuzzleByNumber(parsedNumber.value);
    if (!puzzle || puzzle.date > getLatestPlayableDateString()) {
      return headlessError(
        404,
        "PUZZLE_NOT_FOUND",
        `Order puzzle #${parsedNumber.value} was not found.`,
        { puzzleNumber: parsedNumber.value },
      );
    }

    return headlessJson(
      { puzzle: projectOrderPuzzleMetadata(puzzle) },
      { status: 200, cacheControl: "public, max-age=300" },
    );
  } catch (error) {
    return handleHeadlessError(error);
  }
}
