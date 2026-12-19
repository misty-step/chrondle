import { getAuth, isAuthConfigured } from "@/lib/auth/server";
import { sanitizeRedirectUrl } from "@/lib/auth/shared";

export const dynamic = "force-dynamic";

const VERIFY_LINK_PATHS = new Set(["/api/auth/magic-link/verify", "/api/auth/verify-email"]);

function rewriteLinkVerificationErrorRedirect(
  requestUrl: URL,
  response: Response,
  headers: Headers,
): void {
  if (!VERIFY_LINK_PATHS.has(requestUrl.pathname)) return;
  if (response.status < 300 || response.status >= 400) return;

  const location = headers.get("location");
  if (!location) return;

  let target: URL;
  try {
    target = new URL(location, requestUrl.origin);
  } catch {
    return;
  }

  const errorCode = target.searchParams.get("error");
  if (!errorCode || target.pathname.startsWith("/sign-in")) return;

  const requestedCallback = requestUrl.searchParams.get("callbackURL") || target.pathname;
  const safeRedirect = sanitizeRedirectUrl(requestedCallback, "/");
  const mappedError =
    errorCode === "INVALID_TOKEN" ||
    errorCode === "EXPIRED_TOKEN" ||
    errorCode === "TOKEN_EXPIRED" ||
    errorCode === "token_expired"
      ? "link_expired"
      : errorCode;

  const signInUrl = new URL("/sign-in", requestUrl.origin);
  signInUrl.searchParams.set("error", mappedError);
  if (safeRedirect !== "/") {
    signInUrl.searchParams.set("redirect_url", safeRedirect);
  }

  headers.set("location", signInUrl.pathname + signInUrl.search);
}

async function handleAuthRequest(request: Request): Promise<Response> {
  if (!isAuthConfigured()) {
    return Response.json(
      { error: "Authentication is not configured in this environment." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const auth = getAuth(request);
  const response = await auth.handler(request);
  const requestUrl = new URL(request.url);
  const headers = new Headers(response.headers);

  rewriteLinkVerificationErrorRedirect(requestUrl, response, headers);

  if (requestUrl.pathname === "/api/auth/jwks" && request.method === "GET" && response.ok) {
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
