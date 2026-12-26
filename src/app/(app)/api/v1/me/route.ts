import { getHeadlessStore } from "@/lib/headless/puzzleStore";
import { handleHeadlessError } from "@/lib/headless/routeHelpers";
import { headlessJson } from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const profile = await getHeadlessStore().getPlayerProfile(request.headers);
    return headlessJson(profile, { status: 200, cacheControl: "private, no-store" });
  } catch (error) {
    return handleHeadlessError(error);
  }
}
