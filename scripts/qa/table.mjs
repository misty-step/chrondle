// Run against a disposable local pair of Workers. Never seed the production namespace.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";

const origin = new URL(process.argv[2]);
assert.equal(origin.hostname, "127.0.0.1");
const endpoint = new URL("/api/table", origin);
const tokens = Array.from({ length: 13 }, () => randomUUID().replaceAll("-", ""));
let code;
async function send(body) {
  return fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: Readable.from([body.slice(0, 10), body.slice(10)]),
    duplex: "half",
  });
}

async function act(i, action, options = {}, expect = 200) {
  const response = await send(
    JSON.stringify({ token: tokens[i], code, name: "Guest " + i, action, ...options }),
  );
  const body = await response.json();
  assert.equal(response.status, expect, action + " " + i + " " + body.error);
  assert(tokens.every((token) => !JSON.stringify(body).includes(token)));
  return body;
}

assert.equal((await send("[".repeat(1025))).status, 413);
assert.equal((await send("not-json")).status, 400);
code = (await act(0, "create")).code;
await Promise.all(tokens.slice(1, 12).map((_, i) => act(i + 1, "join")));
await act(12, "join", {}, 409);
await act(1, "start", { cycle: 0, round: 0 }, 409);
const start = await act(0, "start", { cycle: 0, round: 0 });
assert.equal(start.players.length, 12);
assert.equal(start.year, null);
const first = { cycle: 1, round: 1, slot: 0, double: true };
await act(1, "place", first);
await act(1, "place", first, 409);
const waiting = await act(2, "sync");
assert(waiting.players.every((p) => p.pick === undefined));
assert.equal(waiting.year, null);
const picks = await Promise.all(
  tokens.slice(0, 12).map((_, i) => i === 1 ? null : act(i, "place", { ...first, slot: i % 3 })),
);
assert.equal(picks.filter((v) => v?.phase === "reveal").length, 1);
const checks = await Promise.all(tokens.slice(0, 12).map((_, i) => act(i, "sync")));
assert(checks.every((c) => c.year === checks[0].year));
assert(checks.every((c) => c.players.every((p) => p.score === (p.pick.slot === c.correct ? 2 : -1))));
await act(0, "next", { cycle: 1, round: 1 });
await act(1, "place", { ...first, round: 2 }, 409);
await act(1, "place", first, 409);
