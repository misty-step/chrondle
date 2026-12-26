import { buildOpenApiSpec } from "@/lib/headless/openapi";
import { headlessJson } from "@/lib/headless/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  let origin: string | undefined;
  try {
    origin = new URL(request.url).origin;
  } catch {
    origin = undefined;
  }

  return headlessJson(buildOpenApiSpec(origin), {
    status: 200,
    cacheControl: "public, max-age=60, stale-while-revalidate=300",
  });
}
