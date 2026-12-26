import { projectClassicArchiveItem } from "@/lib/headless/classicEngine";
import { getHeadlessStore } from "@/lib/headless/puzzleStore";
import { handleHeadlessError } from "@/lib/headless/routeHelpers";
import {
  getLatestPlayableDateString,
  headlessError,
  headlessJson,
  isValidCalendarDateString,
  parsePositiveIntParam,
} from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const page = parsePositiveIntParam(url.searchParams.get("page"), "page", {
      min: 1,
      fallback: 1,
    });
    if (!page.ok) return page.response;

    const pageSize = parsePositiveIntParam(url.searchParams.get("pageSize"), "pageSize", {
      min: 1,
      max: 100,
      fallback: 20,
    });
    if (!pageSize.ok) return pageSize.response;

    const rawMaxDate = url.searchParams.get("maxDate")?.trim();
    const latestAllowed = getLatestPlayableDateString();
    let effectiveMaxDate = latestAllowed;

    if (rawMaxDate) {
      if (!isValidCalendarDateString(rawMaxDate)) {
        return headlessError(
          400,
          "INVALID_DATE",
          "Query parameter 'maxDate' must be a valid YYYY-MM-DD calendar date.",
          { received: rawMaxDate },
        );
      }
      effectiveMaxDate = rawMaxDate < latestAllowed ? rawMaxDate : latestAllowed;
    }

    const archive = await getHeadlessStore().listClassicArchive({
      page: page.value,
      pageSize: pageSize.value,
      maxDate: effectiveMaxDate,
    });

    return headlessJson(
      {
        puzzles: archive.puzzles.map(projectClassicArchiveItem),
        currentPage: archive.currentPage,
        totalPages: archive.totalPages,
        totalCount: archive.totalCount,
      },
      { status: 200, cacheControl: "public, max-age=60" },
    );
  } catch (error) {
    return handleHeadlessError(error);
  }
}
