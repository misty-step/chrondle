import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/(app)/api/atlas/route";
import { blank } from "./atlas";

const mock = vi.hoisted(() => ({
  user: "one" as string | null,
  files: new Map<string, string>(),
  query: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: mock.user }) }));
vi.mock("@/lib/convexAuth", () => ({ authenticateConvexClient: async () => {} }));
vi.mock("@/lib/convexServer", () => ({
  requireConvexClient: () => ({ query: mock.query }),
  api: {
    users: { getCurrentUser: "current" },
    puzzles: { getUserCompletedPuzzles: "classic", getArchivePuzzles: "catalog" },
    orderPlays: { getUserCompletedOrderPlays: "order" },
  },
}));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({
    env: {
      ATLAS: {
        get: async (key: string) =>
          mock.files.has(key)
            ? { etag: "v", json: async () => JSON.parse(mock.files.get(key)!) }
            : null,
        put: async (key: string, data: string) => mock.files.set(key, data),
      },
    },
  }),
}));
afterEach(() => {
  mock.files.clear();
  mock.user = "one";
  mock.query.mockReset();
});
const origin = "https://www.chrondle.app";
function post(data: unknown = blank(), owner = "one", from = origin, search = "") {
  return POST(
    new Request(origin + "/api/atlas" + search, {
      method: "POST",
      headers: { "X-Atlas-Owner": owner, "content-type": "application/json", origin: from },
      body: JSON.stringify(data),
    }),
  );
}
it("refuses a stale account, cross-site write, invalid record or missing session", async () => {
  expect((await post(blank(), "two")).status).toBe(401);
  expect((await post(blank(), "one", "https://example.org")).status).toBe(403);
  expect((await post({ editions: [{ mode: "Table" }] })).status).toBe(400);
  mock.user = null;
  expect((await post()).status).toBe(401);
  expect(mock.files.size).toBe(0);
});
it("returns the saved collection only to the signed-in owner on another device", async () => {
  const book = {
    editions: [
      { mode: "Classic", number: 8, archive: false, stories: [{ year: 1776, text: "An event" }] },
    ],
    marks: { abcdef0011223344: { at: 10, on: true } },
  };
  const res = await post(book);
  expect(res.headers.get("Cache-Control")).toContain("no-store");
  expect(await (await post()).json()).toEqual(book);
  mock.user = "two";
  expect(await (await post(blank(), "two")).json()).toEqual(blank());
  expect([...mock.files.keys()]).toEqual(["v1/one"]);
});
it("restores completed stories only and never infers a score from old play records", async () => {
  const p = {
    _id: "seen",
    date: "2026-12-16",
    puzzleNumber: 7,
    targetYear: 1789,
    events: ["Discovered"],
  };
  mock.query
    .mockResolvedValueOnce({ _id: "authenticated-player" })
    .mockResolvedValueOnce([{ puzzleId: "seen" }])
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce({
      puzzles: [p, { ...p, _id: "other", puzzleNumber: 8, events: ["Hidden"] }],
      totalPages: 1,
    });
  const res = await post(blank(), "one", origin, "?history=1");
  expect(mock.query).toHaveBeenCalledWith("classic", { userId: "authenticated-player" });
  expect((await res.json()).editions).toEqual([
    {
      mode: "Classic",
      number: 7,
      date: p.date,
      archive: true,
      stories: [{ year: 1789, text: "Discovered" }],
    },
  ]);
});
