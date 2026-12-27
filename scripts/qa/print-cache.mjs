// Run after both Workers are serving. Keep live requests separate from local fixture tests.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const origin = new URL(process.argv[2] ?? "https://www.chrondle.app").origin;
assert.equal(new URL(origin).protocol, "https:", "Supply a deployed HTTPS origin");

// Use independent requests so Chrome's memory cache cannot turn a wire 304 into a 200.
function get(path, tag) {
  return fetch(origin + path, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: tag ? { "If-None-Match": tag } : {},
  });
}

function immutable(response) {
  const policy =
    response.headers
      .get("cache-control")
      ?.toLowerCase()
      .split(/\s*,\s*/) ?? [];
  for (const directive of ["public", "max-age=31536000", "immutable"]) {
    assert(policy.includes(directive), `missing ${directive} in ${policy}`);
  }
  assert(!policy.some((d) => /^(private|no-store|no-cache)\b/.test(d)));
  const tag = response.headers.get("etag");
  assert.match(tag ?? "", /^(?:W\/)?"[^"]+"$/, "missing or invalid ETag");
  return tag;
}

async function verify(path, type, expected) {
  const first = await get(path);
  const bytes = Buffer.from(await first.arrayBuffer());
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("content-type")?.split(";")[0], type);
  assert(bytes.length > 0);
  if (expected) assert(bytes.equals(expected), "lookup differs from Chrome");
  if (type === "image/jpeg") assert.equal(bytes.readUInt16BE(), 0xffd8);
  if (!first.headers.has("etag")) {
    const wildcard = await get(path, "*");
    const size = (await wildcard.arrayBuffer()).byteLength;
    assert.fail(
      `missing ETag on 200. If-None-Match: * returned ${wildcard.status} (${size} bytes)`,
    );
  }
  const tag = immutable(first);

  const hit = await get(path, tag);
  assert.equal(hit.status, 304, "matching If-None-Match must return 304");
  assert.equal((await hit.arrayBuffer()).byteLength, 0);
  assert.equal(immutable(hit), tag);

  if (path.startsWith("/api/prints/")) {
    const stale = await get(path, '"stale-print"');
    assert.equal(stale.status, 200, "stale If-None-Match must return the print");
    assert.equal(immutable(stale), tag);
    assert(bytes.equals(Buffer.from(await stale.arrayBuffer())), "stale response changed");
  }
  console.log(
    `${path}  200 (${bytes.length} bytes) → 304 (0 bytes)  ${tag}  ${first.headers.get("cache-control")}`,
  );
}

async function discover() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    const [lookup] = await Promise.all([
      page.waitForResponse((response) => {
        const url = new URL(response.url());
        return url.origin === origin && /^\/api\/prints\/[a-f0-9]{16}$/.test(url.pathname);
      }),
      page.goto(origin + "/classic"),
    ]);
    assert.equal(lookup.status(), 200, "Classic print lookup unavailable");
    const id = await lookup.text();
    assert.match(id, /^[a-f0-9]{20}$/);
    // Include both themes and the loading plate even if Chrome only painted one.
    const media = await page.evaluate(() => {
      const paths = new Set();
      for (const sheet of document.styleSheets) {
        if (sheet.href && new URL(sheet.href).origin !== location.origin) continue;
        for (const rule of sheet.cssRules) {
          for (const path of rule.cssText.match(/\/_next\/static\/media\/[\w.-]+/g) ?? []) {
            if (/\.(webp|woff2)$/.test(path)) paths.add(path);
          }
        }
      }
      return [...paths];
    });
    for (const image of ["edition-preview", "harbor", "night"]) {
      assert(
        media.some(
          (path) =>
            path.startsWith(`/_next/static/media/${image}.`) && /\.[a-f0-9]{8,}\.webp$/.test(path),
        ),
        `Missing hashed ${image}`,
      );
    }
    return [
      [new URL(lookup.url()).pathname, "text/plain", Buffer.from(id)],
      ["/api/prints/" + id, "image/jpeg"],
      ...media.map((path) => [path, path.endsWith(".woff2") ? "font/woff2" : "image/webp"]),
    ];
  } finally {
    await browser.close();
  }
}

const health = await get("/api/health");
assert.equal(health.status, 200);
const { revision } = await health.json();
assert.match(revision, /^[a-f0-9]{40}$/);
console.log(new Date().toISOString(), origin, "web revision", revision);
const resources = await discover();
for (const resource of resources) {
  try {
    await verify(...resource);
  } catch (error) {
    console.error(resource[0], error.message);
    process.exitCode = 1;
  }
}
