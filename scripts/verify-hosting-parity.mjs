#!/usr/bin/env node

import { pathToFileURL } from "node:url";

const DEFAULT_APP_ORIGIN = "https://www.chrondle.app";

async function capture(name, check) {
  try {
    return { name, ...(await check()) };
  } catch (error) {
    return { name, ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

async function fetchStatus(fetchImpl, url, init) {
  return fetchImpl(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
    ...init,
  });
}

async function defaultQueryConvexCorpus() {
  const [{ ConvexHttpClient }, { api }] = await Promise.all([
    import("convex/browser"),
    import("../convex/_generated/api.js"),
  ]);
  const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL);
  const [totalResult, archive] = await Promise.all([
    client.query(api.puzzles.getTotalPuzzles, {}),
    client.query(api.puzzles.getArchivePuzzles, { page: 1, pageSize: 1 }),
  ]);
  return {
    totalPuzzles: totalResult.count,
    latestPuzzleDate: archive.puzzles[0]?.date ?? null,
  };
}

export async function verifyHostingParity({
  appOrigin = DEFAULT_APP_ORIGIN,
  fetchImpl = fetch,
  queryConvexCorpus = defaultQueryConvexCorpus,
} = {}) {
  const checks = [];

  checks.push(
    await capture("auth-jwks", async () => {
      const response = await fetchStatus(fetchImpl, `${appOrigin}/api/auth/jwks`);
      const body = await response.json().catch(() => null);
      const keys = Array.isArray(body?.keys) ? body.keys : [];
      const hasEs256 = keys.some((key) => key?.alg === "ES256" && key?.kty === "EC");
      return {
        ok: response.status === 200 && hasEs256,
        detail: `HTTP ${response.status}; keys=${keys.length}; es256=${hasEs256}`,
      };
    }),
  );

  checks.push(
    await capture("convex-corpus", async () => {
      const { totalPuzzles, latestPuzzleDate } = await queryConvexCorpus();
      const ok = Number.isInteger(totalPuzzles) && totalPuzzles > 0 && Boolean(latestPuzzleDate);
      return {
        ok,
        detail: `total-puzzles=${totalPuzzles}; latest-date=${latestPuzzleDate ?? "missing"}`,
      };
    }),
  );

  checks.push(
    await capture("app-health", async () => {
      const response = await fetchStatus(fetchImpl, `${appOrigin}/api/health`);
      const body = await response.json();
      const ok = response.status === 200 && body.status === "ok" && body.checks?.convex === "ok";
      return {
        ok,
        detail: `HTTP ${response.status}; convex=${body.checks?.convex ?? "missing"}`,
      };
    }),
  );

  checks.push(
    await capture("sign-in-route", async () => {
      const response = await fetchStatus(fetchImpl, `${appOrigin}/sign-in`);
      const body = await response.text();
      const hasPasswordlessUi = body.includes("Email me a sign-in link") && body.includes("passkey");
      return {
        ok: response.status === 200 && hasPasswordlessUi,
        detail: `HTTP ${response.status}; passwordless-ui=${hasPasswordlessUi}`,
      };
    }),
  );

  for (const [name, path] of [
    ["stripe-checkout-auth-boundary", "/api/stripe/checkout"],
    ["stripe-portal-auth-boundary", "/api/stripe/portal"],
  ]) {
    checks.push(
      await capture(name, async () => {
        const response = await fetchStatus(fetchImpl, `${appOrigin}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        });
        return {
          ok: response.status === 401,
          detail: `HTTP ${response.status}; expected signed-out rejection before provider action`,
        };
      }),
    );
  }

  const observedAt = new Date();
  return {
    ok: checks.every(({ ok }) => ok),
    appOrigin,
    observedAtUtc: observedAt.toISOString(),
    observedAtLocal: observedAt.toLocaleString("en-US", { timeZoneName: "short" }),
    checks,
  };
}

function printHuman(report) {
  console.log(
    `Chrondle hosting parity doctor (${report.observedAtUtc} / ${report.observedAtLocal})`,
  );
  for (const check of report.checks) {
    console.log(`${check.ok ? "PASS" : "FAIL"} ${check.name}: ${check.detail}`);
  }
  console.log(report.ok ? "PASS hosting parity" : "FAIL hosting parity");
}

async function main() {
  const report = await verifyHostingParity();
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHuman(report);
  }
  process.exitCode = report.ok ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
