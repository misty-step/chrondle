import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { admin, jwt, magicLink } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers as nextHeaders } from "next/headers";
import {
  isAdminRole,
  normalizeEmail,
  PASSKEY_PLACEHOLDER_DOMAIN,
  resolveJwtIssuer,
  resolvePasskeyConfig,
  resolveTrustedOrigins,
  visibleEmail,
} from "./shared";

/** Minimal Cloudflare D1 binding interface used by Better Auth's native D1 dialect. */
export interface AuthD1Database {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
      all<T = Record<string, unknown>>(): Promise<{
        results: T[];
        success: boolean;
        meta: unknown;
      }>;
      run(): Promise<{ results: unknown[]; success: boolean; meta: unknown }>;
    };
    first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
    all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean; meta: unknown }>;
    run(): Promise<{ results: unknown[]; success: boolean; meta: unknown }>;
  };
  batch<T = unknown>(statements: unknown[]): Promise<T[]>;
  exec(query: string): Promise<unknown>;
}

/** Cloudflare Email Sending binding (`send_email` with `remote: true`). */
export interface AuthEmailBinding {
  send(message: {
    from: string | { email: string; name?: string };
    to: string | string[];
    subject: string;
    text?: string;
    html?: string;
  }): Promise<unknown>;
}

export interface AuthBindings {
  AUTH_DB?: AuthD1Database;
  BETTER_AUTH_SECRET?: string;
  EMAIL?: AuthEmailBinding;
  EMAIL_FROM?: string;
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_JWT_ISSUER?: string;
  ADMIN_EMAILS?: string;
}

export type MailSender = (to: string, link: string) => Promise<unknown>;

export interface AppSessionUser {
  id: string;
  email: string;
  displayEmail: string | null;
  emailVerified: boolean;
  name: string;
  role: string;
  isAdmin: boolean;
  createdAt: Date | string;
}

export interface AppServerSession {
  user: AppSessionUser;
  session: {
    id: string;
    userId: string;
    expiresAt: Date | string;
  };
}

const DEFAULT_EMAIL_FROM = "chrondle@forms.mistystep.io";
const FRESH_PASSKEY_PREFIX = "new:";

function parseAdminEmails(raw?: string): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function createEmailSender(env: AuthBindings): MailSender {
  return async (to: string, link: string) => {
    const fromEmail = env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
    if (!env.EMAIL) {
      throw new APIError("SERVICE_UNAVAILABLE", {
        message: "Email sign-in is not configured in this environment.",
      });
    }
    const safeLink = escapeHtmlAttribute(link);
    return env.EMAIL.send({
      from: { email: fromEmail, name: "Chrondle" },
      to,
      subject: "Your Chrondle sign-in link",
      text: [
        "Open this link to sign in to Chrondle. It works once, for the next ten minutes.",
        "",
        link,
        "",
        "If you didn't ask for it, you can safely ignore this email.",
      ].join("\n"),
      html: [
        `<p>Open this link to sign in to Chrondle. It works once, for the next ten minutes.</p>`,
        `<p><a href="${safeLink}">Sign in to Chrondle</a></p>`,
        `<p>If you didn't ask for it, you can safely ignore this email.</p>`,
      ].join(""),
    });
  };
}

/**
 * Pure Better Auth factory over Cloudflare D1 (`AUTH_DB`), matching misty-step/moku
 * plus `jwt()` (ES256 JWKS for Convex/DO verification) and `admin()` role support.
 */
export function createAuth(
  env: AuthBindings,
  origin: string,
  arrives = origin,
  mail: MailSender = createEmailSender(env),
) {
  if (!env.AUTH_DB) {
    throw new Error("AUTH_DB binding is not configured");
  }
  const secret = env.BETTER_AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is not configured");
  }

  const normalizedOrigin = origin.replace(/\/+$/, "");
  const normalizedArrives = arrives.replace(/\/+$/, "");
  const passkeyConfig = resolvePasskeyConfig(normalizedOrigin);
  const trustedOrigins = resolveTrustedOrigins(normalizedOrigin, normalizedArrives);
  const jwtIssuer = resolveJwtIssuer(normalizedOrigin, env.BETTER_AUTH_JWT_ISSUER);
  const adminEmails = parseAdminEmails(env.ADMIN_EMAILS);

  return betterAuth({
    // Better Auth 1.7 natively supports Cloudflare D1Database as `database`.
    database: env.AUTH_DB as unknown as Parameters<typeof betterAuth>[0]["database"],
    secret,
    baseURL: normalizedOrigin,
    trustedOrigins,
    basePath: "/api/auth",
    user: {
      changeEmail: {
        enabled: true,
        updateEmailWithoutVerification: false,
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user, url }) => {
        await mail(user.email, url);
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 90,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: true,
      storage: "database",
    },
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
      },
    },
    telemetry: { enabled: false },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const normalized = normalizeEmail(user.email);
            if (normalized && user.emailVerified && adminEmails.has(normalized)) {
              return { data: { ...user, role: "admin" } };
            }
            return { data: user };
          },
        },
        update: {
          before: async (user) => {
            const normalized = normalizeEmail(
              typeof user.email === "string" ? user.email : undefined,
            );
            if (normalized && user.emailVerified === true && adminEmails.has(normalized)) {
              return { data: { ...user, role: "admin" } };
            }
            return { data: user };
          },
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 600,
        storeToken: "hashed",
        rateLimit: { window: 60, max: 3 },
        sendMagicLink: async ({ email, url }) => {
          await mail(email, url);
        },
      }),
      passkey({
        rpID: passkeyConfig.rpID,
        rpName: "Chrondle",
        origin: passkeyConfig.origin,
        registration: {
          // Allows a guest to create a passwordless account directly with a passkey.
          // The user row is created only after WebAuthn verification succeeds.
          requireSession: false,
          resolveUser: () => ({
            id: FRESH_PASSKEY_PREFIX + crypto.randomUUID(),
            name: "Chrondle",
          }),
          afterVerification: async ({ ctx, user }) => {
            if (!user.id.startsWith(FRESH_PASSKEY_PREFIX)) return;
            const created = await ctx.context.internalAdapter.createUser(
              {
                name: "",
                email: crypto.randomUUID() + PASSKEY_PLACEHOLDER_DOMAIN,
                emailVerified: false,
              },
              { method: "passkey" },
            );
            return { userId: created.id };
          },
        },
      }),
      jwt({
        jwks: {
          keyPairConfig: {
            alg: "ES256",
          },
        },
        jwt: {
          issuer: jwtIssuer,
          audience: "convex",
          expirationTime: "15m",
          definePayload: ({ user }) => {
            const realEmail = visibleEmail(user.email);
            const rawRole = typeof user.role === "string" ? user.role : "user";
            const effectiveRole =
              realEmail && user.emailVerified && adminEmails.has(realEmail.toLowerCase())
                ? "admin"
                : rawRole;
            return {
              ...(realEmail ? { email: realEmail.toLowerCase() } : {}),
              email_verified: Boolean(realEmail && user.emailVerified),
              ...(user.name ? { name: user.name } : {}),
              role: effectiveRole,
            };
          },
        },
      }),
      admin({
        defaultRole: "user",
      }),
    ],
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;

const authCache = new WeakMap<AuthD1Database, Map<string, AuthInstance>>();

function readCloudflareEnv(): AuthBindings {
  try {
    const context = getCloudflareContext();
    const cfEnv = (context?.env ?? {}) as Partial<AuthBindings>;
    return {
      AUTH_DB: cfEnv.AUTH_DB,
      BETTER_AUTH_SECRET: cfEnv.BETTER_AUTH_SECRET ?? process.env.BETTER_AUTH_SECRET,
      EMAIL: cfEnv.EMAIL,
      EMAIL_FROM: cfEnv.EMAIL_FROM ?? process.env.EMAIL_FROM,
      BETTER_AUTH_URL: cfEnv.BETTER_AUTH_URL ?? process.env.BETTER_AUTH_URL,
      BETTER_AUTH_JWT_ISSUER: cfEnv.BETTER_AUTH_JWT_ISSUER ?? process.env.BETTER_AUTH_JWT_ISSUER,
      ADMIN_EMAILS: cfEnv.ADMIN_EMAILS ?? process.env.ADMIN_EMAILS,
    };
  } catch {
    return {
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      EMAIL_FROM: process.env.EMAIL_FROM,
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
      BETTER_AUTH_JWT_ISSUER: process.env.BETTER_AUTH_JWT_ISSUER,
      ADMIN_EMAILS: process.env.ADMIN_EMAILS,
    };
  }
}

export function resolveRequestOrigin(
  requestOrHeaders?: Request | Headers,
  fallbackUrl?: string,
): { origin: string; arrives: string } {
  if (requestOrHeaders instanceof Request) {
    const arrives = new URL(requestOrHeaders.url).origin;
    const forwardedHost = requestOrHeaders.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const forwardedProto =
      requestOrHeaders.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      new URL(requestOrHeaders.url).protocol.replace(/:$/, "");
    const publicOrigin =
      fallbackUrl?.trim() || (forwardedHost ? `${forwardedProto}://${forwardedHost}` : arrives);
    return { origin: publicOrigin.replace(/\/+$/, ""), arrives };
  }

  if (requestOrHeaders) {
    const host =
      requestOrHeaders.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      requestOrHeaders.get("host")?.split(",")[0]?.trim();
    const proto =
      requestOrHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      (host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");
    const arrives = host ? `${proto}://${host}` : "http://localhost:3000";
    const publicOrigin = fallbackUrl?.trim() || arrives;
    return { origin: publicOrigin.replace(/\/+$/, ""), arrives };
  }

  const origin = (fallbackUrl?.trim() || "http://localhost:3000").replace(/\/+$/, "");
  return { origin, arrives: origin };
}

export function isAuthConfigured(env: AuthBindings = readCloudflareEnv()): boolean {
  return Boolean(env.AUTH_DB && env.BETTER_AUTH_SECRET?.trim());
}

/**
 * Returns a cached Better Auth instance for the current Cloudflare Worker request.
 */
export function getAuth(
  requestOrHeaders?: Request | Headers,
  envOverride?: AuthBindings,
): AuthInstance {
  const env = envOverride ?? readCloudflareEnv();
  if (!env.AUTH_DB) {
    throw new Error("AUTH_DB binding is not configured");
  }
  const { origin, arrives } = resolveRequestOrigin(requestOrHeaders, env.BETTER_AUTH_URL);
  const cacheKey = `${origin}|${arrives}|${env.BETTER_AUTH_JWT_ISSUER ?? ""}`;
  let byOrigin = authCache.get(env.AUTH_DB);
  if (!byOrigin) {
    byOrigin = new Map();
    authCache.set(env.AUTH_DB, byOrigin);
  }
  let instance = byOrigin.get(cacheKey);
  if (!instance) {
    instance = createAuth(env, origin, arrives);
    byOrigin.set(cacheKey, instance);
  }
  return instance;
}

async function resolveHeaders(requestHeaders?: Headers): Promise<Headers> {
  if (requestHeaders) return requestHeaders;
  return new Headers(await nextHeaders());
}

/**
 * Reads the authenticated Better Auth session from request headers (or Next.js
 * `headers()`). Returns null when signed out or when auth bindings are absent.
 */
export async function getServerSession(
  requestHeaders?: Headers,
  envOverride?: AuthBindings,
): Promise<AppServerSession | null> {
  const env = envOverride ?? readCloudflareEnv();
  if (!isAuthConfigured(env)) return null;

  const hdrs = await resolveHeaders(requestHeaders);
  const auth = getAuth(hdrs, env);
  const result = await auth.api.getSession({ headers: hdrs });
  if (!result?.user || !result?.session) return null;

  const adminEmails = parseAdminEmails(env.ADMIN_EMAILS);
  const displayEmail = visibleEmail(result.user.email);
  const rawRole = typeof result.user.role === "string" ? result.user.role : "user";
  const effectiveRole =
    displayEmail && result.user.emailVerified && adminEmails.has(displayEmail.toLowerCase())
      ? "admin"
      : rawRole;

  return {
    user: {
      id: result.user.id,
      email: result.user.email,
      displayEmail,
      emailVerified: Boolean(result.user.emailVerified),
      name: result.user.name ?? "",
      role: effectiveRole,
      isAdmin: isAdminRole(effectiveRole),
      createdAt: result.user.createdAt,
    },
    session: {
      id: result.session.id,
      userId: result.session.userId,
      expiresAt: result.session.expiresAt,
    },
  };
}

/**
 * Mints a short-lived ES256 Better Auth JWT (`aud: "convex"`) for server-side
 * `ConvexHttpClient` calls.
 */
export async function getServerAuthToken(
  requestHeaders?: Headers,
  envOverride?: AuthBindings,
): Promise<string | null> {
  const env = envOverride ?? readCloudflareEnv();
  if (!isAuthConfigured(env)) return null;

  const hdrs = await resolveHeaders(requestHeaders);
  const auth = getAuth(hdrs, env);
  const result = await auth.api.getToken({ headers: hdrs });
  return result?.token ?? null;
}
