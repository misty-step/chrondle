// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createAuth, type AuthD1Database } from "@/lib/auth/server";
import {
  isAdminRole,
  resolveJwtIssuer,
  resolvePasskeyConfig,
  sanitizeRedirectUrl,
  visibleEmail,
} from "@/lib/auth/shared";

type SqlValue = string | number | bigint | null;

function createInMemoryD1(): AuthD1Database {
  const db = new DatabaseSync(":memory:");
  const migration = readFileSync(resolve(process.cwd(), "migrations/0001_better_auth.sql"), "utf8");
  db.exec(migration);

  const run = (sql: string, args: SqlValue[]) => {
    const statement = db.prepare(sql);
    const results = statement.all(...args);
    const changes = Number((db.prepare("SELECT changes() AS n").get() as { n: number }).n);
    return { results, success: true, meta: { changes, last_row_id: null } };
  };

  const makeStatement = (sql: string, args: SqlValue[] = []) => ({
    bind: (...next: unknown[]) => makeStatement(sql, next as SqlValue[]),
    first: async <T = Record<string, unknown>>() =>
      (db.prepare(sql).get(...args) as T | undefined) ?? null,
    all: async <T = Record<string, unknown>>() =>
      run(sql, args) as { results: T[]; success: boolean; meta: unknown },
    run: async () => run(sql, args),
  });

  return {
    prepare: (sql: string) => makeStatement(sql),
    exec: async (sql: string) => db.exec(sql),
    batch: async <T = unknown>(list: unknown[]) =>
      Promise.all((list as Array<{ all: () => Promise<T> }>).map((statement) => statement.all())),
  };
}

describe("auth shared helpers", () => {
  it("hides placeholder passkey and legacy emails while keeping real emails", () => {
    expect(visibleEmail("player@example.com")).toBe("player@example.com");
    expect(visibleEmail("abc123@passkey.invalid")).toBeNull();
    expect(visibleEmail("user_123@placeholder.local")).toBeNull();
    expect(visibleEmail("")).toBeNull();
  });

  it("sanitizes redirect URLs against open redirects", () => {
    expect(sanitizeRedirectUrl("/settings")).toBe("/settings");
    expect(sanitizeRedirectUrl("/archive?page=2")).toBe("/archive?page=2");
    expect(sanitizeRedirectUrl("https://evil.example/phish")).toBe("/");
    expect(sanitizeRedirectUrl("//evil.example/phish")).toBe("/");
    expect(sanitizeRedirectUrl("/\\evil.example")).toBe("/");
  });

  it("shares chrondle.app RP ID across apex and www", () => {
    expect(resolvePasskeyConfig("https://www.chrondle.app")).toEqual({
      rpID: "chrondle.app",
      origin: ["https://chrondle.app", "https://www.chrondle.app"],
    });
    expect(resolvePasskeyConfig("https://chrondle.app")).toEqual({
      rpID: "chrondle.app",
      origin: ["https://chrondle.app", "https://www.chrondle.app"],
    });
    expect(resolvePasskeyConfig("https://chrondle-preview.mistystep.io")).toEqual({
      rpID: "chrondle-preview.mistystep.io",
      origin: "https://chrondle-preview.mistystep.io",
    });
  });

  it("canonicalizes production JWT issuer and parses admin roles", () => {
    expect(resolveJwtIssuer("https://chrondle.app")).toBe("https://www.chrondle.app");
    expect(resolveJwtIssuer("https://chrondle.mistystep.io")).toBe("https://www.chrondle.app");
    expect(resolveJwtIssuer("https://chrondle-preview.mistystep.io")).toBe(
      "https://chrondle-preview.mistystep.io",
    );
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("user,admin")).toBe(true);
    expect(isAdminRole("user")).toBe(false);
  });
});

describe("Better Auth D1 + JWKS + Magic Link + Admin integration", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "crypto", {
      value: webcrypto,
      configurable: true,
      writable: true,
    });
  });

  const origin = "https://www.chrondle.app";
  const secret = "k7Qm2xV9pL4tR8wZ1nB6cY3hJ5dF0gSaUeXoIrTyWv";

  function makeHarness(adminEmails?: string) {
    const db = createInMemoryD1();
    const inbox: Array<{ to: string; link: string }> = [];
    const auth = createAuth(
      {
        AUTH_DB: db,
        BETTER_AUTH_SECRET: secret,
        EMAIL_FROM: "chrondle@forms.mistystep.io",
        ADMIN_EMAILS: adminEmails,
      },
      origin,
      origin,
      async (to, link) => {
        inbox.push({ to, link });
      },
    );

    let cookie = "";
    const send = async (path: string, method = "GET", body?: object, ip = "203.0.113.10") => {
      const response = await auth.handler(
        new Request(origin + path, {
          method,
          redirect: "manual",
          headers: {
            origin,
            cookie,
            "cf-connecting-ip": ip,
            ...(body ? { "content-type": "application/json" } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        }),
      );
      for (const setCookie of response.headers.getSetCookie()) {
        const [pair] = setCookie.split(";");
        const name = pair.split("=")[0];
        cookie = [
          ...cookie.split("; ").filter((entry) => entry && !entry.startsWith(`${name}=`)),
          ...(/Max-Age=0/i.test(setCookie) ? [] : [pair]),
        ].join("; ");
      }
      return response;
    };

    return { auth, inbox, send };
  }

  it("signs in via single-use magic link, mints an ES256 JWT, and verifies with backend AuthVerifier", async () => {
    const { auth, inbox, send } = makeHarness("admin@chrondle.test");

    const askRes = await send("/api/auth/sign-in/magic-link", "POST", {
      email: "admin@chrondle.test",
      callbackURL: "/settings",
    });
    expect(askRes.status).toBe(200);
    expect(inbox).toHaveLength(1);
    expect(inbox[0].to).toBe("admin@chrondle.test");
    expect(inbox[0].link).toContain("/api/auth/magic-link/verify?token=");

    const verifyUrl = new URL(inbox[0].link);
    const verifyRes = await send(verifyUrl.pathname + verifyUrl.search);
    expect(verifyRes.status).toBe(302);
    expect(verifyRes.headers.get("location")).toBe(`${origin}/settings`);

    // Replaying the same one-time link fails
    const replayRes = await auth.handler(
      new Request(inbox[0].link, { redirect: "manual", headers: { origin } }),
    );
    expect(replayRes.headers.get("location") ?? "").toMatch(/error=/i);

    // Session carries verified email and admin role
    const sessionRes = await send("/api/auth/get-session");
    expect(sessionRes.status).toBe(200);
    const sessionBody = (await sessionRes.json()) as {
      user: { id: string; email: string; emailVerified: boolean; role: string };
    };
    expect(sessionBody.user.email).toBe("admin@chrondle.test");
    expect(sessionBody.user.emailVerified).toBe(true);
    expect(sessionBody.user.role).toBe("admin");

    // Mint ES256 JWT via /api/auth/token and verify via WebCrypto against /api/auth/jwks
    const tokenRes = await send("/api/auth/token");
    expect(tokenRes.status).toBe(200);
    const { token } = (await tokenRes.json()) as { token: string };
    const [rawHeader, rawPayload, rawSig] = token.split(".");
    expect(rawSig).toBeTruthy();

    const decodePart = (segment: string) =>
      Buffer.from(
        segment
          .replace(/-/g, "+")
          .replace(/_/g, "/")
          .padEnd(Math.ceil(segment.length / 4) * 4, "="),
        "base64",
      );
    const header = JSON.parse(decodePart(rawHeader).toString("utf8")) as {
      alg: string;
      kid: string;
    };
    const payload = JSON.parse(decodePart(rawPayload).toString("utf8")) as Record<string, unknown>;
    expect(header.alg).toBe("ES256");
    expect(payload.iss).toBe(origin);
    expect(payload.aud).toBe("convex");
    expect(payload.sub).toBe(sessionBody.user.id);
    expect(payload.email).toBe("admin@chrondle.test");
    expect(payload.email_verified).toBe(true);
    expect(payload.role).toBe("admin");

    const jwksRes = await auth.handler(new Request(`${origin}/api/auth/jwks`, { method: "GET" }));
    expect(jwksRes.status).toBe(200);
    const { keys } = (await jwksRes.json()) as { keys: Array<JsonWebKey & { kid?: string }> };
    const matchingKey = keys.find((key) => key.kid === header.kid);
    expect(matchingKey).toBeDefined();

    const publicKey = await webcrypto.subtle.importKey(
      "jwk",
      matchingKey!,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const signatureOk = await webcrypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      decodePart(rawSig),
      new TextEncoder().encode(`${rawHeader}.${rawPayload}`),
    );
    expect(signatureOk).toBe(true);
  });

  it("rate limits magic-link requests per IP", async () => {
    const { send, inbox } = makeHarness();
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await send(
        "/api/auth/sign-in/magic-link",
        "POST",
        { email: `player${i}@example.com` },
        "203.0.113.55",
      );
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 200, 429, 429]);
    expect(inbox).toHaveLength(3);
  });
});
