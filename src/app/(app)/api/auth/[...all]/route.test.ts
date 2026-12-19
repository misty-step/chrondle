import { describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const handlerMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth/server", () => ({
  isAuthConfigured: () => true,
  getAuth: () => ({
    handler: handlerMock,
  }),
}));

describe("/api/auth/[...all] link verification error redirects", () => {
  it("rewrites expired magic-link redirects from /?error=INVALID_TOKEN to /sign-in?error=link_expired", async () => {
    handlerMock.mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "/?error=INVALID_TOKEN" },
      }),
    );

    const res = await GET(
      new Request("https://www.chrondle.app/api/auth/magic-link/verify?token=bogus&callbackURL=/"),
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/sign-in?error=link_expired");
  });

  it("preserves safe redirect_url when rewriting expired link errors", async () => {
    handlerMock.mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "/settings?error=EXPIRED_TOKEN" },
      }),
    );

    const res = await GET(
      new Request(
        "https://www.chrondle.app/api/auth/magic-link/verify?token=old&callbackURL=/settings",
      ),
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      "/sign-in?error=link_expired&redirect_url=%2Fsettings",
    );
  });

  it("sets public cache headers on successful GET /api/auth/jwks", async () => {
    handlerMock.mockResolvedValueOnce(
      Response.json({ keys: [{ kty: "EC", alg: "ES256" }] }, { status: 200 }),
    );

    const res = await GET(new Request("https://www.chrondle.app/api/auth/jwks"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=600, stale-if-error=300");
  });
});
