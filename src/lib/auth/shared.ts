/**
 * Shared pure authentication helpers safe for both server and browser runtimes.
 */

export const PASSKEY_PLACEHOLDER_DOMAIN = "@passkey.invalid";
export const LEGACY_PLACEHOLDER_DOMAIN = "@placeholder.local";

export const PRODUCTION_ORIGINS = [
  "https://www.chrondle.app",
  "https://chrondle.app",
  "https://chrondle.mistystep.io",
] as const;

export const CANONICAL_PRODUCTION_ISSUER = "https://www.chrondle.app";

/**
 * Returns a displayable email address, hiding synthetic placeholder addresses
 * created for passkey-only or legacy fallback accounts.
 */
export function visibleEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.endsWith(PASSKEY_PLACEHOLDER_DOMAIN) || lower.endsWith(LEGACY_PLACEHOLDER_DOMAIN)) {
    return null;
  }
  return trimmed;
}

/**
 * Normalize a real email for case-insensitive matching. Returns null for empty
 * or placeholder addresses.
 */
export function normalizeEmail(email: string | null | undefined): string | null {
  const real = visibleEmail(email);
  return real ? real.toLowerCase() : null;
}

/**
 * Checks whether a Better Auth role string (which may be comma-separated) or
 * array grants admin access.
 */
export function isAdminRole(role: string | string[] | null | undefined): boolean {
  if (!role) return false;
  if (Array.isArray(role)) {
    return role.some((entry) => entry.trim().toLowerCase() === "admin");
  }
  return role
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .includes("admin");
}

/**
 * Restricts post-sign-in redirects to same-origin relative paths so external
 * URLs or protocol-relative redirects cannot be injected via query strings.
 */
export function sanitizeRedirectUrl(rawUrl: string | null | undefined, fallback = "/"): string {
  if (!rawUrl) return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, "https://chrondle.invalid");
    if (parsed.origin !== "https://chrondle.invalid") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Resolves WebAuthn RP ID and allowed origins for the active deployment origin.
 * Sharing `chrondle.app` across apex and `www.` allows passkeys to work on both.
 */
export function resolvePasskeyConfig(origin: string): {
  rpID: string;
  origin: string | string[];
} {
  const url = new URL(origin);
  const host = url.hostname.toLowerCase();
  if (host === "chrondle.app" || host === "www.chrondle.app") {
    return {
      rpID: "chrondle.app",
      origin: ["https://chrondle.app", "https://www.chrondle.app"],
    };
  }
  return {
    rpID: host,
    origin: url.origin,
  };
}

/**
 * Computes trusted origins for Better Auth CSRF/origin validation.
 */
export function resolveTrustedOrigins(origin: string, arrives?: string): string[] {
  const origins = new Set<string>([origin]);
  if (arrives) origins.add(arrives);
  if ((PRODUCTION_ORIGINS as readonly string[]).includes(origin)) {
    for (const prod of PRODUCTION_ORIGINS) {
      origins.add(prod);
    }
  }
  return Array.from(origins);
}

/**
 * Resolves the canonical JWT `iss` claim for Convex / Cloudflare DO verification.
 * All production hostnames share the single canonical production issuer so tokens
 * minted on apex, www, or alias verify against the single JWKS endpoint.
 */
export function resolveJwtIssuer(origin: string, explicitIssuer?: string): string {
  const configured = explicitIssuer?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if ((PRODUCTION_ORIGINS as readonly string[]).includes(origin)) {
    return CANONICAL_PRODUCTION_ISSUER;
  }
  return origin.replace(/\/+$/, "");
}
