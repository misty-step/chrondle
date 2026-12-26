// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getOpenApi } from "@/app/(app)/openapi.json/route";
import { GET as getVersionedOpenApi } from "@/app/(app)/api/v1/openapi.json/route";
import { GET as getHealth } from "@/app/(app)/api/health/route";
import { createAuth, type AuthD1Database } from "@/lib/auth/server";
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

function createInMemoryAuthD1(): AuthD1Database {
  const db = new DatabaseSync(":memory:");
  const migration = readFileSync(
    path.resolve(process.cwd(), "migrations/0001_better_auth.sql"),
    "utf8",
  );
  db.exec(migration);

  type SqlValue = string | number | bigint | null;
  const run = (sql: string, args: SqlValue[]) => {
    const statement = db.prepare(sql);
    const results = statement.all(...args);
    const changes = Number((db.prepare("SELECT changes() AS n").get() as { n: number }).n);
    return { results, success: true, meta: { changes, last_row_id: null } };
  };

  const makeStatement = (sql: string, args: SqlValue[] = []) => ({
    bind: (...next: unknown[]) => makeStatement(sql, next as SqlValue[]),
    first: async <T = Record<string, unknown>>() =>
      (db.prepare(sql).get(...args) as T | undefined) ?? null,
    all: async <T = Record<string, unknown>>() =>
      run(sql, args) as { results: T[]; success: boolean; meta: unknown },
    run: async () => run(sql, args),
  });

  return {
    prepare: (sql: string) => makeStatement(sql),
    exec: async (sql: string) => db.exec(sql),
    batch: async <T = unknown>(list: unknown[]) =>
      Promise.all((list as Array<{ all: () => Promise<T> }>).map((statement) => statement.all())),
  };
}

function readExportedHttpMethods(routeFile: string): string[] {
  const content = readFileSync(routeFile, "utf8");
  const methods = new Set<string>();
  const fnPattern = /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;
  for (const match of content.matchAll(fnPattern)) {
    methods.add(match[1].toLowerCase());
  }
  const reexportPattern = /export\s*\{([^}]+)\}/g;
  for (const match of content.matchAll(reexportPattern)) {
    for (const token of match[1].split(",")) {
      const name = token
        .trim()
        .split(/\s+as\s+/)
        .pop()
        ?.trim();
      if (name && /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(name)) {
        methods.add(name.toLowerCase());
      }
    }
  }
  return [...methods].sort();
}

describe("OpenAPI 3.1.0, /llms.txt, and /api/health contract", () => {
  beforeEach(() => {
    if (typeof globalThis.crypto?.getRandomValues !== "function") {
      Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
    }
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
    expect(content).toContain("POST /api/auth/passkey/verify-registration");
    expect(content).toContain('"createSession": true');
    expect(content).toContain("X-Chrondle-API-Version");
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

  it("matches exact HTTP methods between route handlers on disk and /openapi.json", async () => {
    const res = await getOpenApi(new Request("https://chrondle.app/openapi.json"));
    const spec = (await res.json()) as {
      paths: Record<string, Record<string, unknown>>;
    };

    const appRoot = path.resolve(process.cwd(), "src/app/(app)");
    const diskV1Routes = collectRouteFiles(path.join(appRoot, "api/v1"), "/api/v1");
    for (const apiPath of diskV1Routes) {
      const diskPath = path.join(
        appRoot,
        apiPath.replace(/^\//, "").replace(/\{([^}]+)\}/g, "[$1]"),
        "route.ts",
      );
      const diskMethods = readExportedHttpMethods(diskPath);
      const docMethods = Object.keys(spec.paths[apiPath] ?? {}).sort();
      expect(docMethods, `HTTP method mismatch for ${apiPath}`).toEqual(diskMethods);
    }

    // Verify non-v1 Next.js API route handlers also match documented HTTP methods
    for (const apiPath of [
      "/api/health",
      "/api/atlas",
      "/api/stripe/checkout",
      "/api/stripe/portal",
      "/api/webhooks/stripe",
      "/openapi.json",
    ]) {
      const diskPath = path.join(appRoot, apiPath.replace(/^\//, ""), "route.ts");
      const diskMethods = readExportedHttpMethods(diskPath);
      const docMethods = Object.keys(spec.paths[apiPath] ?? {}).sort();
      expect(docMethods, `HTTP method mismatch for ${apiPath}`).toEqual(diskMethods);
    }
  });

  it("matches live Better Auth routes and HTTP methods for every documented /api/auth/* path", async () => {
    const res = await getOpenApi(new Request("http://127.0.0.1:3000/openapi.json"));
    const spec = (await res.json()) as {
      paths: Record<string, Record<string, unknown>>;
    };

    const auth = createAuth(
      {
        AUTH_DB: createInMemoryAuthD1(),
        BETTER_AUTH_SECRET: "chrondle-openapi-contract-test-secret-0123456789",
        BETTER_AUTH_URL: "http://127.0.0.1:3000",
      },
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3000",
    );

    const liveAuthMethodsByPath = new Map<string, Set<string>>();
    for (const endpoint of Object.values(auth.api) as Array<{
      path?: string;
      options?: { method?: string | string[] };
    }>) {
      if (!endpoint?.path) continue;
      const fullPath = `/api/auth${endpoint.path}`;
      const rawMethod = endpoint.options?.method;
      const methods = Array.isArray(rawMethod) ? rawMethod : rawMethod ? [rawMethod] : [];
      const set = liveAuthMethodsByPath.get(fullPath) ?? new Set<string>();
      for (const method of methods) set.add(method.toLowerCase());
      liveAuthMethodsByPath.set(fullPath, set);
    }

    const documentedAuthPaths = Object.entries(spec.paths).filter(([routePath]) =>
      routePath.startsWith("/api/auth/"),
    );
    expect(documentedAuthPaths.length).toBeGreaterThanOrEqual(8);

    // Specifically guard against POST regression on passkey generate-authenticate-options
    expect(
      Object.keys(spec.paths["/api/auth/passkey/generate-authenticate-options"] ?? {}),
    ).toEqual(["get"]);

    for (const [routePath, operations] of documentedAuthPaths) {
      const supported = liveAuthMethodsByPath.get(routePath);
      expect(
        supported,
        `Documented auth path ${routePath} missing from live Better Auth`,
      ).toBeDefined();

      for (const method of Object.keys(operations)) {
        expect(
          supported?.has(method.toLowerCase()),
          `Documented ${method.toUpperCase()} ${routePath} is not supported by Better Auth (supported: ${[...(supported ?? [])].join(", ")})`,
        ).toBe(true);

        const upper = method.toUpperCase();
        const request = new Request(`http://127.0.0.1:3000${routePath}`, {
          method: upper,
          headers:
            upper === "POST"
              ? { "Content-Type": "application/json", Origin: "http://127.0.0.1:3000" }
              : { Origin: "http://127.0.0.1:3000" },
          ...(upper === "POST" ? { body: "{}" } : {}),
        });
        const response = await auth.handler(request);
        expect(
          response.status,
          `Live Better Auth returned 404 for documented ${upper} ${routePath}`,
        ).not.toBe(404);
      }
    }

    // Confirm GET /api/auth/passkey/generate-authenticate-options actually returns 200 WebAuthn options
    const passkeyRes = await auth.handler(
      new Request("http://127.0.0.1:3000/api/auth/passkey/generate-authenticate-options", {
        method: "GET",
        headers: { Origin: "http://127.0.0.1:3000" },
      }),
    );
    expect(passkeyRes.status).toBe(200);
    const passkeyOptions = (await passkeyRes.json()) as { challenge?: string };
    expect(typeof passkeyOptions.challenge).toBe("string");

    // Confirm guest passkey registration options return 200 (requireSession: false) and OpenAPI reflects optional auth
    const registerOptionsRes = await auth.handler(
      new Request("http://127.0.0.1:3000/api/auth/passkey/generate-register-options", {
        method: "GET",
        headers: { Origin: "http://127.0.0.1:3000" },
      }),
    );
    expect(registerOptionsRes.status).toBe(200);
    const registerOptions = (await registerOptionsRes.json()) as { challenge?: string };
    expect(typeof registerOptions.challenge).toBe("string");

    const registerOptionsOp = spec.paths["/api/auth/passkey/generate-register-options"]?.get as {
      security?: Array<Record<string, unknown>>;
      responses?: Record<string, unknown>;
    };
    expect(registerOptionsOp.security).toEqual([{}, { sessionCookie: [] }]);
    expect(registerOptionsOp.responses?.["401"]).toBeUndefined();

    const verifyRegistrationOp = spec.paths["/api/auth/passkey/verify-registration"]?.post as {
      security?: Array<Record<string, unknown>>;
      responses?: Record<string, unknown>;
    };
    expect(verifyRegistrationOp.security).toEqual([{}, { sessionCookie: [] }]);
    expect(verifyRegistrationOp.responses?.["401"]).toBeUndefined();
    expect(verifyRegistrationOp).toMatchObject({
      description: expect.stringContaining("createSession: true"),
      requestBody: {
        content: {
          "application/json": {
            schema: {
              required: ["response"],
              properties: { createSession: { type: "boolean", default: false } },
            },
          },
        },
      },
    });

    // Confirm /api/auth/token still requires authentication for guests and OpenAPI documents it
    const tokenRes = await auth.handler(
      new Request("http://127.0.0.1:3000/api/auth/token", {
        method: "GET",
        headers: { Origin: "http://127.0.0.1:3000" },
      }),
    );
    expect(tokenRes.status).toBe(401);
    const tokenOp = spec.paths["/api/auth/token"]?.get as {
      security?: Array<Record<string, unknown>>;
    };
    expect(tokenOp.security).toEqual([{ sessionCookie: [] }]);
  });

  it("defines explicit security on every operation and documents X-Chrondle-API-Version on all headless responses", async () => {
    const res = await getOpenApi(new Request("https://chrondle.app/openapi.json"));
    const spec = (await res.json()) as {
      paths: Record<
        string,
        Record<
          string,
          {
            security?: Array<Record<string, unknown>>;
            responses?: Record<string, { headers?: Record<string, { $ref?: string }> }>;
          }
        >
      >;
      components: {
        securitySchemes: Record<string, unknown>;
        headers?: Record<string, { schema?: { const?: string } }>;
      };
    };

    const declaredSchemes = new Set(Object.keys(spec.components.securitySchemes));
    const usedSchemes = new Set<string>();

    expect(spec.components.headers?.ApiVersionHeader?.schema?.const).toBe(HEADLESS_API_VERSION);

    for (const [routePath, methods] of Object.entries(spec.paths)) {
      const expectsApiVersionHeader =
        routePath === "/openapi.json" ||
        routePath === "/api/v1/openapi.json" ||
        routePath.startsWith("/api/v1/");

      for (const [method, operation] of Object.entries(methods)) {
        expect(
          Array.isArray(operation.security),
          `Missing explicit security array on ${method.toUpperCase()} ${routePath}`,
        ).toBe(true);

        for (const requirement of operation.security ?? []) {
          for (const schemeName of Object.keys(requirement)) {
            expect(
              declaredSchemes.has(schemeName),
              `Unknown security scheme '${schemeName}' on ${method.toUpperCase()} ${routePath}`,
            ).toBe(true);
            usedSchemes.add(schemeName);
          }
        }

        if (expectsApiVersionHeader) {
          for (const [statusCode, responseObj] of Object.entries(operation.responses ?? {})) {
            expect(
              responseObj.headers?.["X-Chrondle-API-Version"]?.$ref,
              `Missing X-Chrondle-API-Version header doc on ${method.toUpperCase()} ${routePath} (${statusCode})`,
            ).toBe("#/components/headers/ApiVersionHeader");
          }
        }
      }
    }

    for (const schemeName of declaredSchemes) {
      expect(usedSchemes.has(schemeName), `Unused security scheme '${schemeName}'`).toBe(true);
    }
  });
});
