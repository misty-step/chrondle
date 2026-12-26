import { projectOrderPuzzleMetadata } from "@/lib/headless/orderEngine";
import { getHeadlessStore } from "@/lib/headless/puzzleStore";
import { handleHeadlessError } from "@/lib/headless/routeHelpers";
import { headlessError, headlessJson, parseDailyDateInput } from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsedDate = parseDailyDateInput(url.searchParams.get("date"));
    if (!parsedDate.ok) {
      return headlessError(
        parsedDate.status,
        parsedDate.code,
        parsedDate.message,
        parsedDate.details,
      );
    }

    const puzzle = await getHeadlessStore().getOrderPuzzleByDate(parsedDate.date);
    if (!puzzle) {
      return headlessError(
        404,
        "PUZZLE_NOT_FOUND",
        `No Order puzzle available for date ${parsedDate.date}.`,
        { date: parsedDate.date },
      );
    }

    return headlessJson(
      { puzzle: projectOrderPuzzleMetadata(puzzle) },
      { status: 200, cacheControl: "public, max-age=60" },
    );
  } catch (error) {
    return handleHeadlessError(error);
  }
}
