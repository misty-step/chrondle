import assert from "node:assert/strict";
import { test } from "vitest";

import { verifyHostingParity } from "./verify-hosting-parity.mjs";

const healthyFetch = async (url, init = {}) => {
  const path = new URL(url).pathname;

  if (path === "/api/auth/jwks") {
    return new Response(
      JSON.stringify({ keys: [{ kid: "k1", kty: "EC", crv: "P-256", alg: "ES256" }] }),
      { status: 200 },
    );
  }
  if (path === "/api/health") {
    return new Response(JSON.stringify({ status: "ok", checks: { convex: "ok" } }), {
      status: 200,
    });
  }
  if (path === "/sign-in") {
    return new Response("<html>Email me a sign-in link · Sign in with a passkey</html>", {
      status: 200,
    });
  }
  if (path === "/api/stripe/checkout" || path === "/api/stripe/portal") {
    assert.equal(init.method, "POST");
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  throw new Error(`unexpected request: ${url}`);
};

const healthyConvexCorpus = async () => ({ totalPuzzles: 365, latestPuzzleDate: "2026-12-19" });

test("passes the Better Auth JWKS, Convex, passwordless sign-in, and charge-free Stripe boundary", async () => {
  const report = await verifyHostingParity({
    appOrigin: "https://www.chrondle.app",
    fetchImpl: healthyFetch,
    queryConvexCorpus: healthyConvexCorpus,
  });

  assert.equal(report.ok, true);
  assert.deepEqual(
    report.checks.map(({ name, ok }) => [name, ok]),
    [
      ["auth-jwks", true],
      ["convex-corpus", true],
      ["app-health", true],
      ["sign-in-route", true],
      ["stripe-checkout-auth-boundary", true],
      ["stripe-portal-auth-boundary", true],
    ],
  );
});

test("fails when Better Auth JWKS is missing ES256 keys", async () => {
  const report = await verifyHostingParity({
    appOrigin: "https://www.chrondle.app",
    queryConvexCorpus: healthyConvexCorpus,
    fetchImpl: async (url, init) => {
      if (new URL(url).pathname === "/api/auth/jwks") {
        return new Response(JSON.stringify({ keys: [] }), { status: 200 });
      }
      return healthyFetch(url, init);
    },
  });

  assert.equal(report.ok, false);
  assert.equal(report.checks.find(({ name }) => name === "auth-jwks")?.ok, false);
});

test("fails if a Stripe endpoint reaches provider logic while signed out", async () => {
  const report = await verifyHostingParity({
    appOrigin: "https://www.chrondle.app",
    queryConvexCorpus: healthyConvexCorpus,
    fetchImpl: async (url, init) => {
      if (new URL(url).pathname === "/api/stripe/checkout") {
        return new Response(JSON.stringify({ url: "https://checkout.stripe.com/session" }), {
          status: 200,
        });
      }
      return healthyFetch(url, init);
    },
  });

  assert.equal(report.ok, false);
  assert.equal(
    report.checks.find(({ name }) => name === "stripe-checkout-auth-boundary")?.ok,
    false,
  );
});

test("fails if the Convex production corpus is empty", async () => {
  const report = await verifyHostingParity({
    appOrigin: "https://www.chrondle.app",
    fetchImpl: healthyFetch,
    queryConvexCorpus: async () => ({ totalPuzzles: 0, latestPuzzleDate: null }),
  });

  assert.equal(report.ok, false);
  assert.equal(report.checks.find(({ name }) => name === "convex-corpus")?.ok, false);
});
