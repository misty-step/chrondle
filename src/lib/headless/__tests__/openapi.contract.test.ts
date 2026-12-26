// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getOpenApi } from "@/app/(app)/openapi.json/route";
import { GET as getVersionedOpenApi } from "@/app/(app)/api/v1/openapi.json/route";
import { GET as getHealth } from "@/app/(app)/api/health/route";
import { HEADLESS_API_VERSION } from "../types";

const { mockGetConvexClient, mockQuery } = vi.hoisted(() => ({
  mockGetConvexClient: vi.fn(),
  mockQuery: vi.fn(),
}));

vi.mock("@/lib/convexServer", () => ({
  api: { health: { systemCheck: "health.systemCheck" } },
  getConvexClient: mockGetConvexClient,
}));

function collectRouteFiles(dir: string, prefix: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];

  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      const segment = entry.replace(/^\[([^\]]+)\]$/, "{$1}");
      results.push(...collectRouteFiles(fullPath, `${prefix}/${segment}`));
    } else if (entry === "route.ts") {
      results.push(prefix);
    }
  }

  return results.sort();
}

function collectRefs(node: unknown, refs: string[] = []): string[] {
  if (!node || typeof node !== "object") return refs;
  if (Array.isArray(node)) {
    for (const item of node) collectRefs(item, refs);
    return refs;
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "$ref" && typeof value === "string") {
      refs.push(value);
    } else {
      collectRefs(value, refs);
    }
  }
  return refs;
}

function resolveJsonPointer(doc: Record<string, unknown>, pointer: string): unknown {
  if (!pointer.startsWith("#/")) return undefined;
  const parts = pointer.slice(2).split("/");
  let current: unknown = doc;
  for (const part of parts) {
    if (
      !current ||
      typeof current !== "object" ||
      !(part in (current as Record<string, unknown>))
    ) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

describe("OpenAPI 3.1.0, /llms.txt, and /api/health contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQuery.mockResolvedValue("ok");
    mockGetConvexClient.mockReturnValue({ query: mockQuery });
  });

  it("serves a valid OpenAPI 3.1.0 document at /openapi.json and /api/v1/openapi.json", async () => {
    const [rootRes, versionedRes] = await Promise.all([
      getOpenApi(new Request("https://chrondle.app/openapi.json")),
      getVersionedOpenApi(new Request("https://chrondle.app/api/v1/openapi.json")),
    ]);

    expect(rootRes.status).toBe(200);
    expect(versionedRes.status).toBe(200);
    expect(rootRes.headers.get("content-type")).toContain("application/json");
    expect(rootRes.headers.get("x-chrondle-api-version")).toBe(HEADLESS_API_VERSION);

    const spec = (await rootRes.json()) as Record<string, unknown>;
    const versionedSpec = (await versionedRes.json()) as Record<string, unknown>;

    expect(spec).toEqual(versionedSpec);
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.jsonSchemaDialect).toBe("https://spec.openapis.org/oas/3.1/dialect/base");
    expect(spec.info).toMatchObject({
      title: "Chrondle Headless API",
    });
    expect(Array.isArray(spec.servers)).toBe(true);
    expect(Array.isArray(spec.tags)).toBe(true);
    expect(spec.paths).toBeTruthy();
    expect(spec.components).toBeTruthy();

    // Every $ref must resolve to an existing component schema or parameter
    const refs = collectRefs(spec);
    expect(refs.length).toBeGreaterThan(20);
    for (const ref of refs) {
      expect(resolveJsonPointer(spec, ref), `Unresolved OpenAPI $ref: ${ref}`).toBeDefined();
    }
  });

  it("maintains exact route parity between /api/v1 route handlers on disk and /openapi.json", async () => {
    const res = await getOpenApi(new Request("https://chrondle.app/openapi.json"));
    const spec = (await res.json()) as { paths: Record<string, unknown> };
    const documentedPaths = Object.keys(spec.paths);

    const appRoot = path.resolve(process.cwd(), "src/app/(app)");
    const diskV1Routes = collectRouteFiles(path.join(appRoot, "api/v1"), "/api/v1");
    const documentedV1Routes = documentedPaths.filter((p) => p.startsWith("/api/v1")).sort();

    expect(diskV1Routes.length).toBeGreaterThanOrEqual(16);
    expect(documentedV1Routes).toEqual(diskV1Routes);

    // Core non-v1 platform endpoints must also be documented
    for (const requiredPath of [
      "/openapi.json",
      "/llms.txt",
      "/api/health",
      "/api/table",
      "/api/prints/status",
      "/api/prints/{id}",
      "/api/atlas",
      "/api/auth/get-session",
      "/api/auth/passkey/verify-registration",
      "/api/stripe/checkout",
      "/api/stripe/portal",
      "/api/webhooks/stripe",
    ]) {
      expect(documentedPaths, `Missing platform path ${requiredPath}`).toContain(requiredPath);
    }
  });

  it("enforces anti-spoiler schemas in OpenAPI definitions", async () => {
    const res = await getOpenApi(new Request("https://chrondle.app/openapi.json"));
    const spec = (await res.json()) as {
      components: {
        schemas: Record<string, { properties?: Record<string, unknown>; required?: string[] }>;
      };
    };

    const classicMetaProps = Object.keys(
      spec.components.schemas.ClassicPuzzleMetadata.properties ?? {},
    );
    expect(classicMetaProps).not.toContain("targetYear");
    expect(classicMetaProps).not.toContain("year");
    expect(classicMetaProps).not.toContain("historicalContext");

    const unplacedOrderProps = Object.keys(
      spec.components.schemas.OrderUnplacedEvent.properties ?? {},
    );
    expect(unplacedOrderProps).toEqual(["id", "text"]);
    expect(unplacedOrderProps).not.toContain("year");
  });

  it("ships a spoiler-free /llms.txt documenting discovery and headless endpoints", () => {
    const llmsPath = path.resolve(process.cwd(), "public/llms.txt");
    const content = readFileSync(llmsPath, "utf8");

    expect(content).toContain("# Chrondle");
    expect(content).toContain("https://chrondle.app/openapi.json");
    expect(content).toContain("https://chrondle.app/api/health");
    expect(content).toContain("/api/v1/rules");
    expect(content).toContain("/api/v1/puzzles/classic/daily");
    expect(content).toContain("/api/v1/games/classic/sessions");
    expect(content).toContain("/api/v1/games/classic/sessions/guess");
    expect(content).toContain("/api/v1/games/classic/sessions/hint");
    expect(content).toContain("/api/v1/games/classic/sessions/outcome");
    expect(content).toContain("/api/v1/puzzles/order/daily");
    expect(content).toContain("/api/v1/games/order/sessions");
    expect(content).toContain("/api/table");
    expect(content).toContain("no year zero");
    expect(content).not.toMatch(/targetYear/i);
  });

  it("returns ok: true with release/version metadata from /api/health", async () => {
    vi.stubEnv("CHRONDLE_REVISION", "abcdef1234567890");
    vi.stubEnv("NEXT_PUBLIC_APP_VERSION", "0.26.1");

    const res = await getHealth();
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      status: "ok",
      service: "chrondle",
      revision: "abcdef1234567890",
      version: "0.26.1",
      checks: {
        convex: "ok",
      },
    });
  });
});
