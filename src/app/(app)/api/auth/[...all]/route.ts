import { getAuth, isAuthConfigured } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

async function handleAuthRequest(request: Request): Promise<Response> {
  if (!isAuthConfigured()) {
    return Response.json(
      { error: "Authentication is not configured in this environment." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const auth = getAuth(request);
  const response = await auth.handler(request);
  const pathname = new URL(request.url).pathname;
  const headers = new Headers(response.headers);

  if (pathname === "/api/auth/jwks" && request.method === "GET" && response.ok) {
    headers.set("Cache-Control", "public, max-age=600, stale-if-error=300");
  } else if (!headers.has("Cache-Control")) {
    headers.set("Cache-Control", "no-store");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function GET(request: Request): Promise<Response> {
  return handleAuthRequest(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleAuthRequest(request);
}
