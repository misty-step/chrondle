// @vitest-environment node
import { it, expect, beforeEach, afterEach, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { editionKey } from "../src/lib/storyArt.ts";
import press, { tick, plan, estimate, editions } from "./press.mjs";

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
      async head(key) {
        return files.has(key) ? {} : null;
      },
      async put(key, data, { onlyIf } = {}) {
        if (!onlyIf) {
          files.set(key, data);
          return {};
        }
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
// A complete real calendar shape with one unprinted event shared by both modes.
async function calendar(env, date = card.date, missing = 1) {
  const rows = Array.from({ length: 6 }, (_, i) => ({ _id: "id" + i, event: "event " + i }));
  const backend = async (_, req) => {
    const { path } = JSON.parse(req.body);
    const value = path.startsWith("events:")
      ? rows
      : {
          puzzles: [
            {
              date,
              targetYear: 1914,
              events: rows.map((r) =>
                path.startsWith("order") ? { id: r._id, text: r.event, year: 1914 } : r.event,
              ),
            },
          ],
        };
    return Response.json({ status: "success", value });
  };
  vi.stubGlobal("fetch", backend);
  const events = await plan(env, date, []);
  const obj = await env.PRINTS.get("state.json");
  const data = await obj.json();
  data.cards.push(...events.slice(missing));
  for (const c of events.slice(missing)) {
    await env.PRINTS.put("lookup/" + editionKey(c.year, c.story), c.print);
  }
  await env.PRINTS.put("state.json", JSON.stringify(data), { onlyIf: { etagMatches: obj.etag } });
  return {
    events,
    mock: (fn) =>
      vi.stubGlobal("fetch", (url, req) =>
        String(url).includes("example.invalid") ? backend(url, req) : fn(url, req),
      ),
  };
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
  const { mock, events } = await calendar(env);
  mock(api);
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
    metadata: { key: events[0].print },
    response: {
      usageMetadata: usage,
      candidates: [{ content: { parts: [{ inlineData: image }] } }],
    },
  };
  api.mockResolvedValueOnce(
    Response.json({ done: true, response: { inlinedResponses: { inlinedResponses: [row] } } }),
  );
  await expect(tick(env, now)).resolves.toBe("published");
  await expect(tick(env, now)).resolves.toBe("awaiting puzzles");
  expect(api).toHaveBeenCalledTimes(3);
  expect(state().cards).toHaveLength(7);
  expect(state().lastPublication.at).toBe(now);
  expect(state().spent).toBeCloseTo(0.0299715, 7);
  expect([...new Set([...files.keys()].sort().map((k) => k.split("/")[0]))]).toEqual([
    "art",
    "ledger",
    "lookup",
    "state.json",
  ]);
});
it("never resends on an ambiguous submission, including concurrent cron ticks", async () => {
  const { env } = fixture();
  const api = vi.fn().mockRejectedValue(new Error("connection interrupted"));
  (await calendar(env)).mock(api);
  await Promise.allSettled([tick(env, now), tick(env, now)]);
  await expect(tick(env, now)).rejects.toThrow("unmatched reservation");
  expect(api).toHaveBeenCalledTimes(1);
});
it("does not buy more prints when the next one exceeds the monthly allowance", async () => {
  const { env } = fixture({ spent: 10.97 });
  const api = vi.fn();
  (await calendar(env)).mock(api);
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

it("rebuilds an empty queue after UTC midnight even with a future cursor", async () => {
  const at = Date.parse("2026-12-17T01:00Z");
  expect(editions(at)).toEqual(["2026-12-16", "2026-12-17", "2026-12-18"]);
  expect(editions(at + 11 * 3600000)).toEqual(["2026-12-17", "2026-12-18"]);
  const { env, state } = fixture({ date: "2026-12-18", queue: [] });
  const { mock, events } = await calendar(env);
  const api = vi.fn().mockResolvedValueOnce(Response.json({ name: "batches/late" }));
  mock(api);
  expect(await tick(env, at)).toBe("submitted");
  expect(state().job.events).toEqual([events[0]]);
  expect(state().job.label).toContain("2026-12-16");
});
it("reports absent credentials without reaching the provider", async () => {
  const { env, files } = fixture();
  delete env.GEMINI_API_KEY;
  await expect(press.scheduled({ scheduledTime: now }, env)).rejects.toThrow("not provisioned");
  expect(JSON.parse(files.get("heartbeat.json"))).toEqual({ at: now, status: "unconfigured" });
});
it("holds billed missing rows across ticks instead of reordering them", async () => {
  const { env, state } = fixture();
  const { mock } = await calendar(env);
  const api = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ name: "batches/partial" }))
    .mockResolvedValueOnce(Response.json({ done: true }));
  mock(api);
  await tick(env, now);
  await expect(tick(env, now)).rejects.toThrow("Incomplete batch");
  expect(state().spent).toBe(0.04);
  expect(state().failed).toHaveLength(1);
  expect(await tick(env, now)).toBe("incomplete");
  expect(api).toHaveBeenCalledTimes(2);
});
it("keeps December charges when planning January and never silently discards demand", async () => {
  const { env, state } = fixture({ date: "2026-12-31", spent: 10.98 });
  const { mock } = await calendar(env, "2026-12-31");
  const api = vi.fn();
  mock(api);
  const at = Date.parse("2027-01-01T01:00Z");
  expect(await tick(env, at)).toBe("budget reached");
  expect(await tick(env, at)).toBe("budget reached");
  expect(state().months["2026-12"]).toBe(10.98);
  expect(state().queue).toHaveLength(1);
  expect(api).not.toHaveBeenCalled();
});
it("refuses to commission an existing unindexed print", async () => {
  const { env, files } = fixture();
  const { mock, events } = await calendar(env);
  const api = vi.fn();
  mock(api);
  files.set("art/" + events[0].print, "exists");
  await expect(tick(env, now)).rejects.toThrow("Unindexed print");
  expect(api).not.toHaveBeenCalled();
});

it("relinks existing originals without commissioning another image", async () => {
  const { env, files } = fixture();
  const { mock, events } = await calendar(env, card.date, 0);
  const api = vi.fn();
  mock(api);
  const c = events[0],
    lookup = "lookup/" + editionKey(c.year, c.story);
  files.delete(lookup);
  files.set("art/" + c.print, "original");
  await tick(env, now);
  expect(files.get(lookup)).toBe(c.print);
  expect(api).not.toHaveBeenCalled();
});
