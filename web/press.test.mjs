// @vitest-environment node
import { it, expect, beforeEach, afterEach, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { tick, plan, estimate } from "./press.mjs";

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
});

const now = Date.parse("2026-12-15T12:00:00Z");
const card = { date: "2026-12-16", year: 1914, story: "A ship sails.", print: "a".repeat(20) };
const usage = { promptTokenCount: 157, candidatesTokenCount: 1120, thoughtsTokenCount: 3481 };
function fixture(overrides = {}) {
  const state = {
    version: 1,
    date: card.date,
    cards: [{ ...card, print: "b".repeat(20), story: "Earlier." }],
    queue: [card],
    spent: 0,
    ...overrides,
  };
  const files = new Map([["state.json", JSON.stringify(state)]]);
  let version = 1;
  const env = {
    GEMINI_API_KEY: "fixture",
    LIBRARY_ORIGIN: "https://example.invalid",
    PRINTS: {
      async get(key) {
        const text = files.get(key);
        return text
          ? { json: async () => JSON.parse(text), text: async () => text, etag: String(version) }
          : null;
      },
      async put(key, data, { onlyIf }) {
        if (onlyIf instanceof Headers) {
          expect(onlyIf.get("if-none-match")).toBe("*");
          if (files.has(key)) return null;
        } else {
          if (onlyIf.etagMatches !== String(version)) return null;
          version++;
        }
        files.set(key, data);
        return { etag: String(version) };
      },
    },
  };
  return { env, files, state: () => JSON.parse(files.get("state.json")) };
}
afterEach(() => vi.unstubAllGlobals());
it("reserves once before submission, polls the same job and retains an immutable receipt", async () => {
  const { env, files, state } = fixture();
  const api = vi
    .fn()
    .mockImplementationOnce(async (url, init) => {
      expect(state().job.reserved).toBe(0.04);
      expect(url).toContain("gemini-nano-banana-3:batchGenerateContent");
      expect(JSON.parse(init.body).batch.input_config.requests.requests).toHaveLength(1);
      return Response.json({ name: "batches/demo" });
    })
    .mockResolvedValueOnce(Response.json({ done: false }));
  vi.stubGlobal("fetch", api);
  await expect(tick(env, now)).resolves.toBe("submitted");
  await expect(tick(env, now)).resolves.toBe("pending");
  const image = {
    mimeType: "image/jpeg",
    data: Buffer.concat([
      Buffer.from([255, 216]),
      Buffer.alloc(5010),
      Buffer.from([255, 217]),
    ]).toString("base64"),
  };
  const row = {
    metadata: { key: card.print },
    response: {
      usageMetadata: usage,
      candidates: [{ content: { parts: [{ inlineData: image }] } }],
    },
  };
  api.mockResolvedValueOnce(
    Response.json({ done: true, response: { inlinedResponses: { inlinedResponses: [row] } } }),
  );
  await expect(tick(env, now)).resolves.toBe("published");
  await expect(tick(env, now)).resolves.toBe("current");
  expect(api).toHaveBeenCalledTimes(3);
  expect(state().cards).toHaveLength(2);
  expect(state().spent).toBeCloseTo(0.0299715, 7);
  expect([...files.keys()].sort().map((k) => k.split("/")[0])).toEqual([
    "art",
    "ledger",
    "lookup",
    "state.json",
  ]);
});
it("never resends on an ambiguous submission, including concurrent cron ticks", async () => {
  const { env } = fixture();
  const api = vi.fn().mockRejectedValue(new Error("connection interrupted"));
  vi.stubGlobal("fetch", api);
  await Promise.allSettled([tick(env, now), tick(env, now)]);
  await expect(tick(env, now)).rejects.toThrow("unmatched reservation");
  expect(api).toHaveBeenCalledTimes(1);
});
it("does not buy more prints when the next one exceeds the monthly allowance", async () => {
  const { env } = fixture({ spent: 10.97 });
  const api = vi.fn();
  vi.stubGlobal("fetch", api);
  expect(await tick(env, now)).toBe("budget reached");
  expect(api).not.toHaveBeenCalled();
  expect(estimate(usage)).toBeLessThan(0.04);
});
it("matches Classic and Order, skips published events and refuses a stale calendar", async () => {
  const { env } = fixture();
  const rows = Array.from({ length: 6 }, (_, i) => ({ event: "Fact " + i, _id: "event" + i }));
  const classic = { date: card.date, targetYear: 1914, events: rows.map((r) => r.event) };
  const order = {
    date: card.date,
    events: rows.map((r, i) => ({ id: i ? "order" + i : r._id, text: r.event, year: 1914 + i })),
  };
  vi.stubGlobal("fetch", async (_, request) => {
    const { path } = JSON.parse(request.body);
    return Response.json({
      status: "success",
      value: path.startsWith("events:")
        ? rows
        : { puzzles: [path.startsWith("order") ? order : classic] },
    });
  });
  const queue = await plan(env, card.date, []);
  expect(queue).toHaveLength(11);
  expect(await plan(env, card.date, queue)).toEqual([]);
  expect(await plan(env, "2026-12-17", [])).toBeNull();
});
