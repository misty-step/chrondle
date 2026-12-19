import { webcrypto } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import authConfig from "../../convex/auth.config";
import { AuthVerifier, authProviderSchema } from "../src/engine/auth";
import { createAuth, type AuthD1Database } from "../../src/lib/auth/server";

function createInMemoryD1(): AuthD1Database {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(resolve(process.cwd(), "migrations/0001_better_auth.sql"), "utf8"));
  const run = (sql: string, args: Array<string | number | bigint | null>) => {
    const results = db.prepare(sql).all(...args);
    const changes = Number((db.prepare("SELECT changes() AS n").get() as { n: number }).n);
    return { results, success: true, meta: { changes, last_row_id: null } };
  };
  const stmt = (sql: string, args: Array<string | number | bigint | null> = []) => ({
    bind: (...next: unknown[]) => stmt(sql, next as Array<string | number | bigint | null>),
    first: async <T = Record<string, unknown>>() =>
      (db.prepare(sql).get(...args) as T | undefined) ?? null,
    all: async <T = Record<string, unknown>>() =>
      run(sql, args) as { results: T[]; success: boolean; meta: unknown },
    run: async () => run(sql, args),
  });
  return {
    prepare: (sql: string) => stmt(sql),
    exec: async (sql: string) => db.exec(sql),
    batch: async <T = unknown>(list: unknown[]) =>
      Promise.all((list as Array<{ all: () => Promise<T> }>).map((entry) => entry.all())),
  };
}

describe("Better Auth JWKS -> Cloudflare DO AuthVerifier compatibility", () => {
  it("validates convex/auth.config.ts providers and verifies a live Better Auth ES256 JWT", async () => {
    Object.defineProperty(globalThis, "crypto", {
      value: webcrypto,
      configurable: true,
      writable: true,
    });

    const providers = authConfig.providers.map((provider) => authProviderSchema.parse(provider));
    const betterAuthProvider = providers.find((p) => p.type === "customJwt");
    expect(betterAuthProvider).toBeDefined();

    const origin = "https://www.chrondle.app";
    const inbox: string[] = [];
    const auth = createAuth(
      {
        AUTH_DB: createInMemoryD1(),
        BETTER_AUTH_SECRET: "k7Qm2xV9pL4tR8wZ1nB6cY3hJ5dF0gSaUeXoIrTyWv",
        EMAIL_FROM: "chrondle@forms.mistystep.io",
        ADMIN_EMAILS: "owner@chrondle.app",
      },
      origin,
      origin,
      async (_to, link) => {
        inbox.push(link);
      },
    );

    const ask = await auth.handler(
      new Request(`${origin}/api/auth/sign-in/magic-link`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ email: "owner@chrondle.app" }),
      }),
    );
    expect(ask.status).toBe(200);
    const verifyRes = await auth.handler(
      new Request(inbox[0], { redirect: "manual", headers: { origin } }),
    );
    const cookie = verifyRes.headers
      .getSetCookie()
      .map((entry) => entry.split(";")[0])
      .join("; ");

    const tokenRes = await auth.handler(
      new Request(`${origin}/api/auth/token`, { headers: { origin, cookie } }),
    );
    expect(tokenRes.status).toBe(200);
    const { token } = (await tokenRes.json()) as { token: string };

    const verifier = new AuthVerifier(providers, async (input) =>
      auth.handler(new Request(String(input), { method: "GET" })),
    );
    const verified = await verifier.verify(token);
    expect(verified.identity.issuer).toBe("https://www.chrondle.app");
    expect(verified.identity.email).toBe("owner@chrondle.app");
    expect(verified.identity.emailVerified).toBe(true);
    expect(verified.identity.role).toBe("admin");
  });
});
