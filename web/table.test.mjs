// @vitest-environment node
import { expect, it, vi } from "vitest";
import service from "./table.mjs";

vi.mock("cloudflare:workers", () => ({ DurableObject: class {} }));

it.each([
  ["a".repeat(16), "lookup/", "text/plain", 204],
  ["b".repeat(20), "art/", "image/jpeg", 404],
])(
  "revalidates the immutable print %s without caching misses",
  async (id, prefix, type, missing) => {
    const tag = '"version"';
    const get = vi.fn(async (key, options) => {
      expect(key).toBe(prefix + id);
      const condition = options?.onlyIf;
      expect(condition?.has("If-Match")).toBeFalsy();
      return condition?.get("If-None-Match") === tag
        ? { httpEtag: tag }
        : { httpEtag: tag, body: "print" };
    });
    const fetch = (headers) =>
      service.fetch(new Request("https://example.org/api/prints/" + id, { headers }), {
        PRINTS: { get },
      });

    for (const headers of [undefined, { "If-None-Match": '"old"', "If-Match": '"ignored"' }]) {
      const result = await fetch(headers);
      expect(result.status).toBe(200);
      expect(result.headers.get("Content-Type")).toBe(type);
      expect(result.headers.get("ETag")).toBe(tag);
      expect(result.headers.get("Cache-Control")).toContain("immutable");
      expect(await result.text()).toBe("print");
    }
    const hit = await fetch({ "If-None-Match": tag });
    expect(hit.status).toBe(304);
    expect(hit.body).toBeNull();
    expect(hit.headers.get("ETag")).toBe(tag);
    expect(hit.headers.get("Cache-Control")).toContain("immutable");
    get.mockResolvedValueOnce(null);
    const miss = await fetch({ "If-None-Match": tag });
    expect(miss.status).toBe(missing);
    expect(miss.headers.get("Cache-Control")).toBe("no-store");
  },
);
