import { GAME_CONFIG } from "@/lib/constants";
import { HEADLESS_API_VERSION } from "./types";

const PRODUCTION_SERVER_URL = "https://chrondle.app";

export interface OpenApiDocument {
  openapi: "3.1.0";
  jsonSchemaDialect: string;
  info: {
    title: string;
    version: string;
    summary: string;
    description: string;
    license: {
      name: string;
      url: string;
    };
  };
  servers: Array<{ url: string; description: string }>;
  tags: Array<{ name: string; description: string }>;
  paths: Record<string, Record<string, unknown>>;
  components: {
    securitySchemes: Record<string, unknown>;
    headers: Record<string, unknown>;
    parameters: Record<string, unknown>;
    schemas: Record<string, unknown>;
  };
}

const PUBLIC_SECURITY: Array<Record<string, string[]>> = [];
const OPTIONAL_SESSION_COOKIE_SECURITY: Array<Record<string, string[]>> = [
  {},
  { sessionCookie: [] },
];
const HEADLESS_SESSION_SECURITY: Array<Record<string, string[]>> = [
  { headlessSessionHeader: [] },
  { headlessSessionBearer: [] },
  { headlessSessionQuery: [] },
];
const HEADLESS_PERSISTING_SESSION_SECURITY: Array<Record<string, string[]>> = [
  { headlessSessionHeader: [] },
  { headlessSessionBearer: [] },
  { headlessSessionQuery: [] },
  { headlessSessionHeader: [], sessionCookie: [] },
  { headlessSessionBearer: [], sessionCookie: [] },
  { headlessSessionQuery: [], sessionCookie: [] },
];

function apiVersionHeaders() {
  return {
    "X-Chrondle-API-Version": {
      $ref: "#/components/headers/ApiVersionHeader",
    },
  };
}

function errorResponse(description: string) {
  return {
    description,
    headers: apiVersionHeaders(),
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/HeadlessErrorResponse" },
      },
    },
  };
}

function jsonContent(schemaRef: string) {
  return {
    "application/json": {
      schema: { $ref: schemaRef },
    },
  };
}

export function buildOpenApiSpec(requestOrigin?: string): OpenApiDocument {
  const version = process.env.NEXT_PUBLIC_APP_VERSION || "0.27.0";
  const servers: Array<{ url: string; description: string }> = [
    { url: PRODUCTION_SERVER_URL, description: "Production" },
    { url: "https://www.chrondle.app", description: "Production (canonical webhook host)" },
  ];

  if (
    requestOrigin &&
    requestOrigin !== PRODUCTION_SERVER_URL &&
    requestOrigin !== "https://www.chrondle.app"
  ) {
    servers.unshift({ url: requestOrigin, description: "Current host" });
  }

  return {
    openapi: "3.1.0",
    jsonSchemaDialect: "https://spec.openapis.org/oas/3.1/dialect/base",
    info: {
      title: "Chrondle Headless API",
      version,
      summary: "Deterministic, spoiler-free JSON HTTP API for Chrondle daily history puzzles.",
      description:
        "Machine-readable API for native iOS clients and autonomous verifiers. Supports Classic year-guessing puzzles, Order chronological placement puzzles, multiplayer Table rooms, player stats/streaks, Better Auth sessions/passkeys, and health/discovery endpoints. Historical years use negative integers for BC and positive integers for AD with no year zero.",
      license: {
        name: "MIT",
        url: "https://chrondle.app/terms",
      },
    },
    servers,
    tags: [
      { name: "Discovery", description: "Health, OpenAPI specification, agent guide, and rules." },
      {
        name: "Classic",
        description: "Spoiler-free Classic year-guessing puzzles and game sessions.",
      },
      {
        name: "Order",
        description: "Spoiler-free Order chronological placement puzzles and sessions.",
      },
      {
        name: "Player",
        description: "Authenticated player profile, streaks, and completion stats.",
      },
      { name: "Table", description: "Multiplayer Table rooms (2-12 players) and print artwork." },
      { name: "Auth", description: "Better Auth session, passkey, magic-link, and JWT endpoints." },
      {
        name: "Account & Billing",
        description: "Atlas keepsake sync and Stripe subscription flows.",
      },
    ],
    paths: {
      "/api/health": {
        get: {
          tags: ["Discovery"],
          operationId: "getHealth",
          summary: "Check service health and backend connectivity",
          security: PUBLIC_SECURITY,
          responses: {
            "200": {
              description: "Service and backend healthy",
              content: jsonContent("#/components/schemas/HealthResponse"),
            },
            "500": {
              description: "Backend configuration missing",
              content: jsonContent("#/components/schemas/HealthResponse"),
            },
            "503": {
              description: "Backend unreachable or unhealthy",
              content: jsonContent("#/components/schemas/HealthResponse"),
            },
          },
        },
        head: {
          tags: ["Discovery"],
          operationId: "headHealth",
          summary: "Lightweight liveness probe",
          security: PUBLIC_SECURITY,
          responses: {
            "200": { description: "Healthy" },
            "500": { description: "Configuration missing" },
            "503": { description: "Backend unhealthy" },
          },
        },
      },
      "/openapi.json": {
        get: {
          tags: ["Discovery"],
          operationId: "getOpenApiSpec",
          summary: "Retrieve the OpenAPI 3.1.0 specification",
          security: PUBLIC_SECURITY,
          responses: {
            "200": {
              description: "OpenAPI 3.1.0 JSON document",
              headers: apiVersionHeaders(),
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/api/v1/openapi.json": {
        get: {
          tags: ["Discovery"],
          operationId: "getVersionedOpenApiSpec",
          summary: "Versioned alias for the OpenAPI 3.1.0 specification",
          security: PUBLIC_SECURITY,
          responses: {
            "200": {
              description: "OpenAPI 3.1.0 JSON document",
              headers: apiVersionHeaders(),
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/llms.txt": {
        get: {
          tags: ["Discovery"],
          operationId: "getLlmsGuide",
          summary: "Plain-text agent and native client discovery guide",
          security: PUBLIC_SECURITY,
          responses: {
            "200": {
              description: "Spoiler-free plain-text guide",
              content: {
                "text/plain": {
                  schema: { type: "string" },
                },
              },
            },
          },
        },
      },
      "/api/v1/rules": {
        get: {
          tags: ["Discovery"],
          operationId: "getRules",
          summary: "Retrieve Chrondle game rules, year bounds, and API metadata",
          security: PUBLIC_SECURITY,
          responses: {
            "200": {
              description: "Machine-readable game rules",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/RulesResponse"),
            },
          },
        },
      },
      "/api/v1/me": {
        get: {
          tags: ["Player"],
          operationId: "getCurrentPlayer",
          summary: "Inspect current player identity, streak, and completion statistics",
          description:
            "Returns `{ authenticated: false, user: null, stats: null }` when unauthenticated, or the signed-in player profile and streak stats when authenticated via Better Auth session cookie.",
          security: OPTIONAL_SESSION_COOKIE_SECURITY,
          responses: {
            "200": {
              description: "Player authentication state and statistics",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/PlayerProfileResponse"),
            },
          },
        },
      },
      "/api/v1/puzzles/classic/daily": {
        get: {
          tags: ["Classic"],
          operationId: "getDailyClassicPuzzle",
          summary: "Fetch spoiler-free daily Classic puzzle metadata and first clue",
          description:
            "Pass the player's local calendar date (`YYYY-MM-DD`) via `date`. Defaults to UTC date if omitted. Never returns the hidden target year.",
          security: PUBLIC_SECURITY,
          parameters: [{ $ref: "#/components/parameters/DailyDateQuery" }],
          responses: {
            "200": {
              description: "Spoiler-free Classic puzzle metadata",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/ClassicPuzzleMetadataResponse"),
            },
            "400": errorResponse("Invalid or unpublished date"),
            "404": errorResponse("Puzzle not found for date"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/puzzles/classic": {
        get: {
          tags: ["Classic"],
          operationId: "listClassicArchive",
          summary: "List spoiler-free Classic archive puzzles",
          security: PUBLIC_SECURITY,
          parameters: [
            { $ref: "#/components/parameters/PageQuery" },
            { $ref: "#/components/parameters/PageSizeQuery" },
            { $ref: "#/components/parameters/MaxDateQuery" },
          ],
          responses: {
            "200": {
              description: "Paginated Classic archive summaries without answer years",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/ClassicArchiveResponse"),
            },
            "400": errorResponse("Invalid pagination or maxDate parameter"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/puzzles/classic/{number}": {
        get: {
          tags: ["Classic"],
          operationId: "getClassicPuzzleByNumber",
          summary: "Fetch spoiler-free Classic archive puzzle metadata and first clue",
          security: PUBLIC_SECURITY,
          parameters: [{ $ref: "#/components/parameters/PuzzleNumberPath" }],
          responses: {
            "200": {
              description: "Spoiler-free Classic puzzle metadata",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/ClassicPuzzleMetadataResponse"),
            },
            "400": errorResponse("Invalid puzzle number"),
            "404": errorResponse("Puzzle not found"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/games/classic/sessions": {
        post: {
          tags: ["Classic"],
          operationId: "startClassicSession",
          summary: "Start a spoiler-free headless Classic puzzle session",
          description:
            "Request body is optional; omitting the body starts today's daily Classic puzzle with 6 attempts. Returns a signed, spoiler-free `sessionToken` and initial state.",
          security: PUBLIC_SECURITY,
          requestBody: {
            required: false,
            content: jsonContent("#/components/schemas/StartClassicSessionRequest"),
          },
          responses: {
            "201": {
              description: "Session started",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/ClassicSessionEnvelope"),
            },
            "400": errorResponse("Invalid puzzle selector or maxAttempts"),
            "404": errorResponse("Puzzle not found"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/games/classic/sessions/current": {
        get: {
          tags: ["Classic"],
          operationId: "getClassicSession",
          summary: "Inspect current Classic session state",
          description:
            "Provide the signed session token in `X-Chrondle-Session` header, `Authorization: Bearer <token>`, or `sessionToken` query parameter. Never leaks targetYear before completion.",
          security: HEADLESS_SESSION_SECURITY,
          responses: {
            "200": {
              description: "Current Classic session state",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/ClassicSessionEnvelope"),
            },
            "401": errorResponse("Missing or invalid session token"),
            "404": errorResponse("Referenced puzzle not found"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/games/classic/sessions/hint": {
        post: {
          tags: ["Classic"],
          operationId: "revealClassicHint",
          summary: "Reveal the next historical clue for an active Classic session",
          description:
            "Provide the signed session token via `X-Chrondle-Session`, `Authorization: Bearer <token>`, `sessionToken` query parameter, or `sessionToken` in the JSON body.",
          security: HEADLESS_SESSION_SECURITY,
          requestBody: {
            required: false,
            content: jsonContent("#/components/schemas/SessionTokenBody"),
          },
          responses: {
            "200": {
              description: "Next clue revealed with updated signed sessionToken",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/ClassicHintResponse"),
            },
            "400": errorResponse("Invalid JSON body"),
            "401": errorResponse("Missing or invalid session token"),
            "404": errorResponse("Referenced puzzle not found"),
            "409": errorResponse("Game already complete or all clues already revealed"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/games/classic/sessions/guess": {
        post: {
          tags: ["Classic"],
          operationId: "submitClassicGuess",
          summary: "Submit a year guess in an active Classic session",
          description:
            "Accepts a signed nonzero integer year (`year: -44` for 44 BC, `year: 1969` for 1969 AD) or `{ year: 44, era: 'BC' }`. Year 0 is forbidden. Provide the signed session token via `X-Chrondle-Session`, `Authorization: Bearer <token>`, `sessionToken` query parameter, or `sessionToken` in the JSON body. Include a Better Auth session cookie to persist completed games to an account.",
          security: HEADLESS_PERSISTING_SESSION_SECURITY,
          requestBody: {
            required: true,
            content: jsonContent("#/components/schemas/SubmitClassicGuessRequest"),
          },
          responses: {
            "200": {
              description: "Guess evaluated with structured feedback and updated sessionToken",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/ClassicGuessResponse"),
            },
            "400": errorResponse("Invalid year, year zero forbidden, or out-of-range year"),
            "401": errorResponse("Missing or invalid session token"),
            "404": errorResponse("Referenced puzzle not found"),
            "409": errorResponse("Duplicate guess or game already complete"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/games/classic/sessions/outcome": {
        get: {
          tags: ["Classic"],
          operationId: "getClassicOutcome",
          summary: "Read verified final outcome for a completed Classic session",
          description:
            "Returns `409 GAME_NOT_COMPLETE` while the puzzle is still active so the target year cannot be queried early.",
          security: HEADLESS_SESSION_SECURITY,
          responses: {
            "200": {
              description:
                "Verified final outcome including targetYear, context, all clues, and spoiler-free shareText",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/ClassicOutcomeResponse"),
            },
            "401": errorResponse("Missing or invalid session token"),
            "404": errorResponse("Referenced puzzle not found"),
            "409": errorResponse("Game is not complete yet"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/puzzles/order/daily": {
        get: {
          tags: ["Order"],
          operationId: "getDailyOrderPuzzle",
          summary: "Fetch spoiler-free daily Order puzzle metadata and anchor event",
          security: PUBLIC_SECURITY,
          parameters: [{ $ref: "#/components/parameters/DailyDateQuery" }],
          responses: {
            "200": {
              description: "Spoiler-free Order puzzle metadata",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/OrderPuzzleMetadataResponse"),
            },
            "400": errorResponse("Invalid or unpublished date"),
            "404": errorResponse("Order puzzle not found for date"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/puzzles/order": {
        get: {
          tags: ["Order"],
          operationId: "listOrderArchive",
          summary: "List spoiler-free Order archive puzzles",
          security: PUBLIC_SECURITY,
          parameters: [
            { $ref: "#/components/parameters/PageQuery" },
            { $ref: "#/components/parameters/PageSizeQuery" },
            { $ref: "#/components/parameters/MaxDateQuery" },
          ],
          responses: {
            "200": {
              description: "Paginated Order archive summaries without event years",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/OrderArchiveResponse"),
            },
            "400": errorResponse("Invalid pagination or maxDate parameter"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/puzzles/order/{number}": {
        get: {
          tags: ["Order"],
          operationId: "getOrderPuzzleByNumber",
          summary: "Fetch spoiler-free Order archive puzzle metadata and anchor event",
          security: PUBLIC_SECURITY,
          parameters: [{ $ref: "#/components/parameters/PuzzleNumberPath" }],
          responses: {
            "200": {
              description: "Spoiler-free Order puzzle metadata",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/OrderPuzzleMetadataResponse"),
            },
            "400": errorResponse("Invalid puzzle number"),
            "404": errorResponse("Order puzzle not found"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/games/order/sessions": {
        post: {
          tags: ["Order"],
          operationId: "startOrderSession",
          summary: "Start a spoiler-free headless Order puzzle session",
          description:
            "Request body is optional; omitting the body starts today's daily Order puzzle. Exposes only the anchor card's year and the active card's text.",
          security: PUBLIC_SECURITY,
          requestBody: {
            required: false,
            content: jsonContent("#/components/schemas/StartOrderSessionRequest"),
          },
          responses: {
            "201": {
              description: "Order session started",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/OrderSessionEnvelope"),
            },
            "400": errorResponse("Invalid puzzle selector"),
            "404": errorResponse("Order puzzle not found"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/games/order/sessions/current": {
        get: {
          tags: ["Order"],
          operationId: "getOrderSession",
          summary: "Inspect current Order session state",
          security: HEADLESS_SESSION_SECURITY,
          responses: {
            "200": {
              description: "Current Order session state",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/OrderSessionEnvelope"),
            },
            "401": errorResponse("Missing or invalid session token"),
            "404": errorResponse("Referenced Order puzzle not found"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/games/order/sessions/place": {
        post: {
          tags: ["Order"],
          operationId: "submitOrderPlacement",
          summary: "Place the active event card into a chronological timeline slot",
          description:
            "Provide the signed session token via `X-Chrondle-Session`, `Authorization: Bearer <token>`, `sessionToken` query parameter, or `sessionToken` in the JSON body. Include a Better Auth session cookie to persist completed games to an account.",
          security: HEADLESS_PERSISTING_SESSION_SECURITY,
          requestBody: {
            required: true,
            content: jsonContent("#/components/schemas/SubmitOrderPlacementRequest"),
          },
          responses: {
            "200": {
              description: "Placement evaluated with updated timeline and sessionToken",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/OrderPlaceResponse"),
            },
            "400": errorResponse("Invalid slot index"),
            "401": errorResponse("Missing or invalid session token"),
            "404": errorResponse("Referenced Order puzzle not found"),
            "409": errorResponse("Game already complete"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/v1/games/order/sessions/outcome": {
        get: {
          tags: ["Order"],
          operationId: "getOrderOutcome",
          summary: "Read verified final outcome for a completed Order session",
          security: HEADLESS_SESSION_SECURITY,
          responses: {
            "200": {
              description: "Verified final Order timeline, score, and spoiler-free shareText",
              headers: apiVersionHeaders(),
              content: jsonContent("#/components/schemas/OrderOutcomeResponse"),
            },
            "401": errorResponse("Missing or invalid session token"),
            "404": errorResponse("Referenced Order puzzle not found"),
            "409": errorResponse("Game is not complete yet"),
            "503": errorResponse("Puzzle backend unavailable"),
          },
        },
      },
      "/api/table": {
        post: {
          tags: ["Table"],
          operationId: "dispatchTableAction",
          summary: "Create, join, sync, start, place, or advance a multiplayer Table room",
          security: PUBLIC_SECURITY,
          description:
            "Stateless RPC endpoint backed by the `chrondle-table` Durable Object service. Supports `create`, `join`, `sync`, `start`, `place`, and `next` actions for 2-12 players without exposing undealt card years or other players' open picks.",
          requestBody: {
            required: true,
            content: jsonContent("#/components/schemas/TableCommandRequest"),
          },
          responses: {
            "200": {
              description: "Private per-player room projection",
              content: jsonContent("#/components/schemas/TableViewResponse"),
            },
            "400": { description: "Invalid action, seat token, or room code" },
            "405": { description: "Only POST is allowed" },
            "409": { description: "Room state conflict or rule error" },
            "413": { description: "Payload exceeds 1024-byte bound" },
            "415": { description: "Content-Type must be application/json" },
            "503": { description: "No free room codes available" },
          },
        },
      },
      "/api/prints/status": {
        get: {
          tags: ["Table"],
          operationId: "getPrintsStatus",
          summary: "Read print illustration catalog heartbeat status",
          security: PUBLIC_SECURITY,
          responses: {
            "200": {
              description: "Latest print catalog heartbeat",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      at: { type: "string" },
                      status: { type: "string" },
                    },
                    required: ["at", "status"],
                  },
                },
              },
            },
            "503": { description: "Print heartbeat unavailable" },
          },
        },
      },
      "/api/prints/{id}": {
        get: {
          tags: ["Table"],
          operationId: "getPrintAsset",
          summary: "Resolve a 16-hex print lookup key or 20-hex print JPEG asset",
          security: PUBLIC_SECURITY,
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string", pattern: "^([a-f0-9]{16}|[a-f0-9]{20})$" },
            },
          ],
          responses: {
            "200": { description: "Plain-text lookup ID or immutable JPEG illustration" },
            "204": { description: "Lookup key has no assigned illustration yet" },
            "404": { description: "Unknown print asset" },
          },
        },
      },
      "/api/atlas": {
        post: {
          tags: ["Account & Billing"],
          operationId: "syncAtlas",
          summary: "Persist and optionally recover an authenticated player's keepsake Atlas",
          security: [{ sessionCookie: [] }],
          parameters: [
            {
              name: "X-Atlas-Owner",
              in: "header",
              required: true,
              schema: { type: "string" },
              description: "Must match the authenticated Better Auth user ID.",
            },
            {
              name: "history",
              in: "query",
              required: false,
              schema: { type: "string" },
              description: "When present, merges completed historical puzzles from Convex.",
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { type: "object" },
              },
            },
          },
          responses: {
            "200": { description: "Merged Atlas book JSON" },
            "400": { description: "Invalid Atlas schema" },
            "401": { description: "Unauthenticated or mismatched X-Atlas-Owner" },
            "403": { description: "Cross-origin or non-JSON request" },
            "413": { description: "Payload exceeds 12MB" },
            "503": { description: "Atlas storage unavailable" },
          },
        },
      },
      "/api/auth/get-session": {
        get: {
          tags: ["Auth"],
          operationId: "getAuthSession",
          summary: "Inspect the current Better Auth session",
          security: OPTIONAL_SESSION_COOKIE_SECURITY,
          responses: {
            "200": { description: "Active session JSON or null" },
            "429": { description: "Rate limit exceeded" },
            "503": { description: "Auth not configured" },
          },
        },
      },
      "/api/auth/jwks": {
        get: {
          tags: ["Auth"],
          operationId: "getAuthJwks",
          summary: "Fetch public ES256 JSON Web Key Set for Convex JWT verification",
          security: PUBLIC_SECURITY,
          responses: {
            "200": { description: "JWKS document" },
            "429": { description: "Rate limit exceeded" },
            "503": { description: "Auth not configured" },
          },
        },
      },
      "/api/auth/token": {
        get: {
          tags: ["Auth"],
          operationId: "getAuthToken",
          summary: "Mint a short-lived Better Auth JWT for authenticated Convex access",
          security: [{ sessionCookie: [] }],
          responses: {
            "200": { description: "Signed JWT token payload" },
            "401": { description: "Not signed in" },
          },
        },
      },
      "/api/auth/sign-in/magic-link": {
        post: {
          tags: ["Auth"],
          operationId: "sendMagicLink",
          summary: "Request a passwordless magic-link sign-in email",
          security: PUBLIC_SECURITY,
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["email"],
                  properties: {
                    email: { type: "string", format: "email" },
                    callbackURL: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Magic link issued" },
            "400": { description: "Invalid email or payload" },
          },
        },
      },
      "/api/auth/passkey/generate-register-options": {
        get: {
          tags: ["Auth"],
          operationId: "generatePasskeyRegisterOptions",
          summary: "Generate WebAuthn passkey registration challenge",
          description:
            "Works both for guests creating a new passwordless account (a user record is created only after WebAuthn verification succeeds) and for signed-in players adding another passkey.",
          security: OPTIONAL_SESSION_COOKIE_SECURITY,
          responses: {
            "200": { description: "WebAuthn registration options" },
            "429": { description: "Rate limit exceeded" },
            "503": { description: "Auth not configured" },
          },
        },
      },
      "/api/auth/passkey/verify-registration": {
        post: {
          tags: ["Auth"],
          operationId: "verifyPasskeyRegistration",
          summary: "Verify and store a newly registered passkey credential",
          description:
            "Guests must send `createSession: true` alongside `response` to sign in immediately. If omitted or false, verification still creates the account and registers the passkey, but the guest stays signed out. Signed-in players can omit the flag to add a passkey to their existing account.",
          security: OPTIONAL_SESSION_COOKIE_SECURITY,
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["response"],
                  properties: {
                    response: {
                      type: "object",
                      description: "The complete WebAuthn registration credential as JSON.",
                    },
                    name: { type: "string", description: "Name for the passkey." },
                    createSession: {
                      type: "boolean",
                      default: false,
                      description:
                        "Set to true to sign in immediately and receive a session cookie.",
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description:
                "Passkey registered. Only `createSession: true` sets a session cookie and returns `session` and `user`.",
            },
            "400": {
              description: "Invalid WebAuthn attestation or missing registration challenge",
            },
            "429": { description: "Rate limit exceeded" },
            "503": { description: "Auth not configured" },
          },
        },
      },
      "/api/auth/passkey/generate-authenticate-options": {
        get: {
          tags: ["Auth"],
          operationId: "generatePasskeyAuthOptions",
          summary: "Generate WebAuthn passkey authentication challenge",
          security: PUBLIC_SECURITY,
          responses: {
            "200": { description: "WebAuthn authentication options" },
            "429": { description: "Rate limit exceeded" },
            "503": { description: "Auth not configured" },
          },
        },
      },
      "/api/auth/passkey/verify-authentication": {
        post: {
          tags: ["Auth"],
          operationId: "verifyPasskeyAuthentication",
          summary: "Verify a WebAuthn passkey assertion and create a session",
          security: PUBLIC_SECURITY,
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object" } } },
          },
          responses: {
            "200": { description: "Authenticated session created" },
            "400": { description: "Invalid WebAuthn assertion" },
          },
        },
      },
      "/api/auth/sign-out": {
        post: {
          tags: ["Auth"],
          operationId: "signOut",
          summary: "Terminate the current Better Auth session",
          security: OPTIONAL_SESSION_COOKIE_SECURITY,
          requestBody: {
            required: false,
            content: { "application/json": { schema: { type: "object" } } },
          },
          responses: {
            "200": { description: "Signed out" },
            "429": { description: "Rate limit exceeded" },
            "503": { description: "Auth not configured" },
          },
        },
      },
      "/api/stripe/checkout": {
        post: {
          tags: ["Account & Billing"],
          operationId: "createStripeCheckout",
          summary: "Create a Stripe Checkout session for monthly or annual archive access",
          security: [{ sessionCookie: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["plan"],
                  properties: {
                    plan: { type: "string", enum: ["monthly", "annual"] },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Stripe Checkout redirect URL",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["url"],
                    properties: { url: { type: "string", format: "uri" } },
                  },
                },
              },
            },
            "400": { description: "Invalid plan" },
            "401": { description: "Authentication required" },
            "503": { description: "Stripe checkout unconfigured" },
          },
        },
      },
      "/api/stripe/portal": {
        post: {
          tags: ["Account & Billing"],
          operationId: "createStripePortal",
          summary: "Create a Stripe Customer Portal session for an existing subscriber",
          security: [{ sessionCookie: [] }],
          responses: {
            "200": {
              description: "Stripe Customer Portal URL",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["url"],
                    properties: { url: { type: "string", format: "uri" } },
                  },
                },
              },
            },
            "401": { description: "Authentication required" },
            "404": { description: "No Stripe subscription found" },
            "503": { description: "Stripe billing unconfigured" },
          },
        },
      },
      "/api/webhooks/stripe": {
        post: {
          tags: ["Account & Billing"],
          operationId: "handleStripeWebhook",
          summary:
            "Stripe webhook receiver (canonical host https://www.chrondle.app/api/webhooks/stripe)",
          security: [{ stripeSignature: [] }],
          responses: {
            "200": { description: "Webhook processed" },
            "400": { description: "Missing or invalid Stripe signature" },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        sessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "better-auth.session_token",
          description: "Better Auth session cookie for authenticated player endpoints.",
        },
        headlessSessionHeader: {
          type: "apiKey",
          in: "header",
          name: "X-Chrondle-Session",
          description:
            "HMAC-signed spoiler-free session token returned by session start/move endpoints.",
        },
        headlessSessionBearer: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "chr1",
          description:
            "Alternative Bearer transport for signed headless session tokens (`Authorization: Bearer chr1.<payload>.<sig>`).",
        },
        headlessSessionQuery: {
          type: "apiKey",
          in: "query",
          name: "sessionToken",
          description: "Alternative query parameter transport for signed headless session tokens.",
        },
        stripeSignature: {
          type: "apiKey",
          in: "header",
          name: "stripe-signature",
          description: "Stripe webhook HMAC signature header.",
        },
      },
      headers: {
        ApiVersionHeader: {
          description:
            "Headless JSON API major version emitted on /openapi.json, /api/v1/openapi.json, and all /api/v1/* responses.",
          schema: {
            type: "string",
            const: HEADLESS_API_VERSION,
          },
        },
      },
      parameters: {
        DailyDateQuery: {
          name: "date",
          in: "query",
          required: false,
          description:
            "Player local calendar date in YYYY-MM-DD format (up to UTC+14). Defaults to current UTC date.",
          schema: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        },
        MaxDateQuery: {
          name: "maxDate",
          in: "query",
          required: false,
          description: "Exclude puzzles dated after this YYYY-MM-DD local date.",
          schema: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        },
        PageQuery: {
          name: "page",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1, default: 1 },
        },
        PageSizeQuery: {
          name: "pageSize",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
        },
        PuzzleNumberPath: {
          name: "number",
          in: "path",
          required: true,
          schema: { type: "integer", minimum: 1 },
        },
      },
      schemas: {
        HeadlessErrorResponse: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                details: { type: "object", additionalProperties: true },
              },
            },
          },
        },
        HealthResponse: {
          type: "object",
          required: ["ok", "status", "service", "revision", "version", "checks"],
          properties: {
            ok: { type: "boolean" },
            status: { type: "string", enum: ["ok", "error"] },
            service: { type: "string", const: "chrondle" },
            revision: { type: "string" },
            version: { type: "string" },
            error: { type: "string" },
            checks: {
              type: "object",
              required: ["convex"],
              properties: {
                convex: { type: "string", enum: ["ok", "missing", "unhealthy"] },
              },
            },
          },
        },
        YearBounds: {
          type: "object",
          required: ["min", "max", "excludesZero"],
          properties: {
            min: { type: "integer", example: GAME_CONFIG.MIN_YEAR },
            max: { type: "integer", example: GAME_CONFIG.MAX_YEAR },
            excludesZero: { type: "boolean", const: true },
          },
        },
        RulesResponse: {
          type: "object",
          required: ["apiVersion", "service", "version", "yearBounds", "classic", "order", "table"],
          properties: {
            apiVersion: { type: "string", const: HEADLESS_API_VERSION },
            service: { type: "string", const: "chrondle" },
            version: { type: "string" },
            yearBounds: { $ref: "#/components/schemas/YearBounds" },
            classic: {
              type: "object",
              required: ["defaultMaxAttempts", "maxClues", "variants", "feedbackDirections"],
              properties: {
                defaultMaxAttempts: { type: "integer", const: GAME_CONFIG.MAX_GUESSES },
                maxClues: { type: "integer", const: GAME_CONFIG.MAX_GUESSES },
                variants: { type: "array", items: { type: "string", enum: ["classic", "closer"] } },
                feedbackDirections: {
                  type: "array",
                  items: { type: "string", enum: ["higher", "lower", "exact"] },
                },
              },
            },
            order: {
              type: "object",
              required: ["anchorIncluded", "roundsPerPuzzle"],
              properties: {
                anchorIncluded: { type: "boolean", const: true },
                roundsPerPuzzle: { type: "integer", example: 5 },
              },
            },
            table: {
              type: "object",
              required: ["endpoint", "minPlayers", "maxPlayers", "actions"],
              properties: {
                endpoint: { type: "string", const: "/api/table" },
                minPlayers: { type: "integer", const: 2 },
                maxPlayers: { type: "integer", const: 12 },
                actions: {
                  type: "array",
                  items: {
                    type: "string",
                    enum: ["create", "join", "sync", "start", "place", "next"],
                  },
                },
              },
            },
          },
        },
        PlayerStatsSnapshot: {
          type: "object",
          required: [
            "currentStreak",
            "longestStreak",
            "totalPlays",
            "perfectGames",
            "completionRate",
            "hasArchiveAccess",
            "completedClassicCount",
            "completedOrderCount",
          ],
          properties: {
            currentStreak: { type: "integer" },
            longestStreak: { type: "integer" },
            totalPlays: { type: "integer" },
            perfectGames: { type: "integer" },
            completionRate: { type: "integer" },
            hasArchiveAccess: { type: "boolean" },
            completedClassicCount: { type: "integer" },
            completedOrderCount: { type: "integer" },
          },
        },
        PlayerProfileResponse: {
          type: "object",
          required: ["authenticated", "user", "stats"],
          properties: {
            authenticated: { type: "boolean" },
            user: {
              type: ["object", "null"],
              properties: {
                id: { type: "string" },
                name: { type: "string" },
                email: { type: ["string", "null"] },
                role: { type: "string" },
              },
            },
            stats: {
              oneOf: [{ $ref: "#/components/schemas/PlayerStatsSnapshot" }, { type: "null" }],
            },
          },
        },
        ClassicPuzzleMetadata: {
          type: "object",
          required: [
            "puzzleId",
            "puzzleNumber",
            "date",
            "totalClues",
            "initialClue",
            "playCount",
            "avgGuesses",
            "maxAttempts",
            "yearBounds",
          ],
          properties: {
            puzzleId: { type: "string" },
            puzzleNumber: { type: "integer", minimum: 1 },
            date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
            totalClues: { type: "integer", minimum: 1, maximum: 6 },
            initialClue: { type: "string" },
            playCount: { type: "integer", minimum: 0 },
            avgGuesses: { type: "number", minimum: 0 },
            maxAttempts: { type: "integer", const: GAME_CONFIG.MAX_GUESSES },
            yearBounds: { $ref: "#/components/schemas/YearBounds" },
          },
        },
        ClassicPuzzleMetadataResponse: {
          type: "object",
          required: ["puzzle"],
          properties: {
            puzzle: { $ref: "#/components/schemas/ClassicPuzzleMetadata" },
          },
        },
        ClassicArchiveResponse: {
          type: "object",
          required: ["puzzles", "currentPage", "totalPages", "totalCount"],
          properties: {
            puzzles: {
              type: "array",
              items: {
                type: "object",
                required: [
                  "puzzleId",
                  "puzzleNumber",
                  "date",
                  "totalClues",
                  "playCount",
                  "avgGuesses",
                ],
                properties: {
                  puzzleId: { type: "string" },
                  puzzleNumber: { type: "integer" },
                  date: { type: "string" },
                  totalClues: { type: "integer" },
                  playCount: { type: "integer" },
                  avgGuesses: { type: "number" },
                },
              },
            },
            currentPage: { type: "integer" },
            totalPages: { type: "integer" },
            totalCount: { type: "integer" },
          },
        },
        StartClassicSessionRequest: {
          type: "object",
          properties: {
            puzzleNumber: { type: "integer", minimum: 1 },
            date: {
              description:
                "Player's local day. Defaults to UTC. With puzzleNumber this sets the day for streak credit without changing the puzzle.",
              type: "string",
              pattern: "^\\d{4}-\\d{2}-\\d{2}$",
            },
            variant: { type: "string", enum: ["classic", "closer"], default: "classic" },
            maxAttempts: {
              type: ["integer", "null"],
              minimum: 1,
              maximum: GAME_CONFIG.MAX_GUESSES,
              description: "Defaults to 6 for classic or null (unlimited) for closer.",
            },
          },
        },
        SessionTokenBody: {
          type: "object",
          properties: {
            sessionToken: { type: "string" },
          },
        },
        SubmitClassicGuessRequest: {
          type: "object",
          required: ["year"],
          properties: {
            sessionToken: { type: "string" },
            year: {
              type: "integer",
              description:
                "Nonzero integer year (negative for BC when era omitted, positive when era specified).",
            },
            era: {
              type: "string",
              enum: ["BC", "AD", "BCE", "CE"],
              description: "Optional era qualifier. When set, `year` must be a positive integer.",
            },
          },
        },
        ClassicAttemptFeedback: {
          type: "object",
          required: [
            "attemptNumber",
            "year",
            "formattedYear",
            "direction",
            "temporalHint",
            "correct",
            "cluesUsed",
          ],
          properties: {
            attemptNumber: { type: "integer", minimum: 1 },
            year: { type: "integer" },
            formattedYear: { type: "string" },
            direction: { type: "string", enum: ["higher", "lower", "exact"] },
            temporalHint: { type: "string", enum: ["later", "earlier", "exact"] },
            correct: { type: "boolean" },
            cluesUsed: { type: "integer", minimum: 1, maximum: 6 },
          },
        },
        ClassicVerifiedOutcome: {
          type: "object",
          required: [
            "verified",
            "result",
            "targetYear",
            "targetYearFormatted",
            "era",
            "attemptsUsed",
            "cluesUsed",
            "historicalContext",
            "allClues",
            "shareText",
            "completedAt",
          ],
          properties: {
            verified: { type: "boolean", const: true },
            result: { type: "string", enum: ["won", "lost"] },
            targetYear: { type: "integer" },
            targetYearFormatted: { type: "string" },
            era: { type: "string", enum: ["BC", "AD"] },
            attemptsUsed: { type: "integer" },
            cluesUsed: { type: "integer" },
            historicalContext: { type: ["string", "null"] },
            allClues: { type: "array", items: { type: "string" } },
            shareText: { type: "string" },
            completedAt: { type: "integer" },
          },
        },
        ClassicSessionState: {
          type: "object",
          required: [
            "mode",
            "variant",
            "status",
            "isComplete",
            "hasWon",
            "puzzle",
            "clues",
            "hints",
            "attempts",
            "attemptsUsed",
            "maxAttempts",
            "remainingAttempts",
            "outcome",
          ],
          properties: {
            mode: { type: "string", const: "classic" },
            variant: { type: "string", enum: ["classic", "closer"] },
            status: { type: "string", enum: ["in_progress", "won", "lost"] },
            isComplete: { type: "boolean" },
            hasWon: { type: "boolean" },
            puzzle: {
              type: "object",
              required: ["puzzleId", "puzzleNumber", "date", "totalClues", "yearBounds"],
              properties: {
                puzzleId: { type: "string" },
                puzzleNumber: { type: "integer" },
                date: { type: "string" },
                totalClues: { type: "integer" },
                yearBounds: { $ref: "#/components/schemas/YearBounds" },
              },
            },
            clues: { type: "array", items: { type: "string" } },
            hints: {
              type: "object",
              required: ["revealed", "total", "remaining"],
              properties: {
                revealed: { type: "integer" },
                total: { type: "integer" },
                remaining: { type: "integer" },
              },
            },
            attempts: {
              type: "array",
              items: { $ref: "#/components/schemas/ClassicAttemptFeedback" },
            },
            attemptsUsed: { type: "integer" },
            maxAttempts: { type: ["integer", "null"] },
            remainingAttempts: { type: ["integer", "null"] },
            outcome: {
              oneOf: [{ $ref: "#/components/schemas/ClassicVerifiedOutcome" }, { type: "null" }],
            },
          },
        },
        ClassicSessionEnvelope: {
          type: "object",
          required: ["sessionToken", "state"],
          properties: {
            sessionToken: { type: "string" },
            state: { $ref: "#/components/schemas/ClassicSessionState" },
          },
        },
        ClassicHintResponse: {
          type: "object",
          required: ["sessionToken", "clueNumber", "revealedClue", "state"],
          properties: {
            sessionToken: { type: "string" },
            clueNumber: { type: "integer", minimum: 2, maximum: 6 },
            revealedClue: { type: "string" },
            state: { $ref: "#/components/schemas/ClassicSessionState" },
          },
        },
        ClassicGuessResponse: {
          type: "object",
          required: ["sessionToken", "feedback", "state"],
          properties: {
            sessionToken: { type: "string" },
            feedback: { $ref: "#/components/schemas/ClassicAttemptFeedback" },
            state: { $ref: "#/components/schemas/ClassicSessionState" },
            persisted: { type: "boolean" },
            stats: {
              oneOf: [{ $ref: "#/components/schemas/PlayerStatsSnapshot" }, { type: "null" }],
            },
          },
        },
        ClassicOutcomeResponse: {
          type: "object",
          required: ["verified", "outcome", "state"],
          properties: {
            verified: { type: "boolean", const: true },
            outcome: { $ref: "#/components/schemas/ClassicVerifiedOutcome" },
            state: { $ref: "#/components/schemas/ClassicSessionState" },
          },
        },
        OrderAnchorEvent: {
          type: "object",
          required: ["id", "text", "year", "formattedYear"],
          properties: {
            id: { type: "string" },
            text: { type: "string" },
            year: { type: "integer" },
            formattedYear: { type: "string" },
          },
        },
        OrderUnplacedEvent: {
          type: "object",
          required: ["id", "text"],
          properties: {
            id: { type: "string" },
            text: { type: "string" },
          },
        },
        OrderPuzzleMetadataResponse: {
          type: "object",
          required: ["puzzle"],
          properties: {
            puzzle: {
              type: "object",
              required: [
                "puzzleId",
                "puzzleNumber",
                "date",
                "totalEvents",
                "totalRounds",
                "anchor",
              ],
              properties: {
                puzzleId: { type: "string" },
                puzzleNumber: { type: "integer" },
                date: { type: "string" },
                totalEvents: { type: "integer" },
                totalRounds: { type: "integer" },
                anchor: { $ref: "#/components/schemas/OrderAnchorEvent" },
              },
            },
          },
        },
        OrderArchiveResponse: {
          type: "object",
          required: ["puzzles", "currentPage", "totalPages", "totalCount"],
          properties: {
            puzzles: {
              type: "array",
              items: {
                type: "object",
                required: ["puzzleId", "puzzleNumber", "date", "totalEvents", "totalRounds"],
                properties: {
                  puzzleId: { type: "string" },
                  puzzleNumber: { type: "integer" },
                  date: { type: "string" },
                  totalEvents: { type: "integer" },
                  totalRounds: { type: "integer" },
                },
              },
            },
            currentPage: { type: "integer" },
            totalPages: { type: "integer" },
            totalCount: { type: "integer" },
          },
        },
        StartOrderSessionRequest: {
          type: "object",
          properties: {
            puzzleNumber: { type: "integer", minimum: 1 },
            date: {
              description:
                "Player's local day. Defaults to UTC. With puzzleNumber this sets the day for streak credit without changing the puzzle.",
              type: "string",
              pattern: "^\\d{4}-\\d{2}-\\d{2}$",
            },
          },
        },
        SubmitOrderPlacementRequest: {
          type: "object",
          required: ["slot"],
          properties: {
            sessionToken: { type: "string" },
            slot: { type: "integer", minimum: 0 },
          },
        },
        OrderPlacementFeedback: {
          type: "object",
          required: [
            "round",
            "eventId",
            "text",
            "year",
            "formattedYear",
            "chosenSlot",
            "correctSlot",
            "correct",
            "points",
          ],
          properties: {
            round: { type: "integer" },
            eventId: { type: "string" },
            text: { type: "string" },
            year: { type: "integer" },
            formattedYear: { type: "string" },
            chosenSlot: { type: "integer" },
            correctSlot: { type: "integer" },
            correct: { type: "boolean" },
            points: { type: "integer", enum: [0, 1] },
          },
        },
        OrderVerifiedOutcome: {
          type: "object",
          required: [
            "verified",
            "score",
            "maxScore",
            "points",
            "timeline",
            "shareText",
            "completedAt",
          ],
          properties: {
            verified: { type: "boolean", const: true },
            score: { type: "integer" },
            maxScore: { type: "integer" },
            points: { type: "array", items: { type: "integer", enum: [0, 1] } },
            timeline: {
              type: "array",
              items: { $ref: "#/components/schemas/OrderAnchorEvent" },
            },
            shareText: { type: "string" },
            completedAt: { type: "integer" },
          },
        },
        OrderSessionState: {
          type: "object",
          required: [
            "mode",
            "status",
            "isComplete",
            "puzzle",
            "round",
            "roundsCompleted",
            "remainingRounds",
            "score",
            "maxScore",
            "timeline",
            "currentCard",
            "validSlots",
            "history",
            "outcome",
          ],
          properties: {
            mode: { type: "string", const: "order" },
            status: { type: "string", enum: ["in_progress", "completed"] },
            isComplete: { type: "boolean" },
            puzzle: {
              type: "object",
              required: ["puzzleId", "puzzleNumber", "date", "totalEvents", "totalRounds"],
              properties: {
                puzzleId: { type: "string" },
                puzzleNumber: { type: "integer" },
                date: { type: "string" },
                totalEvents: { type: "integer" },
                totalRounds: { type: "integer" },
              },
            },
            round: { type: "integer" },
            roundsCompleted: { type: "integer" },
            remainingRounds: { type: "integer" },
            score: { type: "integer" },
            maxScore: { type: "integer" },
            timeline: {
              type: "array",
              items: { $ref: "#/components/schemas/OrderAnchorEvent" },
            },
            currentCard: {
              oneOf: [{ $ref: "#/components/schemas/OrderUnplacedEvent" }, { type: "null" }],
            },
            validSlots: { type: "array", items: { type: "integer" } },
            history: {
              type: "array",
              items: { $ref: "#/components/schemas/OrderPlacementFeedback" },
            },
            outcome: {
              oneOf: [{ $ref: "#/components/schemas/OrderVerifiedOutcome" }, { type: "null" }],
            },
          },
        },
        OrderSessionEnvelope: {
          type: "object",
          required: ["sessionToken", "state"],
          properties: {
            sessionToken: { type: "string" },
            state: { $ref: "#/components/schemas/OrderSessionState" },
          },
        },
        OrderPlaceResponse: {
          type: "object",
          required: ["sessionToken", "feedback", "state"],
          properties: {
            sessionToken: { type: "string" },
            feedback: { $ref: "#/components/schemas/OrderPlacementFeedback" },
            state: { $ref: "#/components/schemas/OrderSessionState" },
            persisted: { type: "boolean" },
            stats: {
              oneOf: [{ $ref: "#/components/schemas/PlayerStatsSnapshot" }, { type: "null" }],
            },
          },
        },
        OrderOutcomeResponse: {
          type: "object",
          required: ["verified", "outcome", "state"],
          properties: {
            verified: { type: "boolean", const: true },
            outcome: { $ref: "#/components/schemas/OrderVerifiedOutcome" },
            state: { $ref: "#/components/schemas/OrderSessionState" },
          },
        },
        TableCommandRequest: {
          type: "object",
          required: ["action", "token"],
          properties: {
            action: { type: "string", enum: ["create", "join", "sync", "start", "place", "next"] },
            token: { type: "string", pattern: "^[a-f0-9]{32}$" },
            code: {
              type: "string",
              description: "4-character room code (required except on create).",
            },
            name: { type: "string", minLength: 1, maxLength: 24 },
            rules: { type: "string", enum: ["race", "team"] },
            cycle: { type: "integer" },
            round: { type: "integer" },
            slot: { type: "integer", minimum: 0 },
            double: { type: "boolean" },
          },
        },
        TableViewResponse: {
          type: "object",
          required: [
            "code",
            "rules",
            "duration",
            "cycle",
            "round",
            "phase",
            "remaining",
            "timeline",
            "host",
            "usedDouble",
            "players",
          ],
          properties: {
            code: { type: "string" },
            rules: { type: "string", enum: ["race", "team"] },
            duration: { type: "integer" },
            cycle: { type: "integer" },
            round: { type: "integer" },
            phase: { type: "string", enum: ["lobby", "picking", "reveal", "finished"] },
            remaining: { type: "integer" },
            story: { type: "string" },
            print: { type: "string" },
            timeline: { type: "array", items: { type: "object" } },
            year: { type: ["integer", "null"] },
            correct: { type: ["integer", "null"] },
            host: { type: "boolean" },
            usedDouble: { type: "boolean" },
            players: { type: "array", items: { type: "object" } },
          },
        },
      },
    },
  };
}
