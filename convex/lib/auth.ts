"use node";

import { ConvexError } from "convex/values";

export type AuthIdentity = {
  subject?: string;
  email?: string;
  emailVerified?: boolean;
  role?: string | string[];
  // Legacy Clerk JWT metadata fields (kept for transition compatibility)
  public_metadata?: Record<string, unknown>;
  publicMetadata?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
} | null;

export type AuthCtx = {
  auth: {
    getUserIdentity: () => Promise<AuthIdentity>;
  };
};

function hasAdminRoleValue(value: unknown): boolean {
  if (typeof value === "string") {
    return value
      .split(",")
      .map((part) => part.trim().toLowerCase())
      .includes("admin");
  }
  if (Array.isArray(value)) {
    return value.some(
      (entry) => typeof entry === "string" && entry.trim().toLowerCase() === "admin",
    );
  }
  return false;
}

/**
 * Server-side admin check.
 *
 * - Derives role strictly from the verified JWT identity (`role` claim from
 *   Better Auth `admin()` plugin, plus legacy metadata shapes during transition).
 * - Rejects when unauthenticated or lacking the `admin` role.
 * - Never trusts client-provided flags or user IDs.
 */
export async function requireAdmin(ctx: AuthCtx) {
  const identity = await ctx.auth.getUserIdentity();

  if (!identity) {
    throw new ConvexError("Unauthorized");
  }

  const candidateRoles: unknown[] = [
    identity.role,
    identity["public_metadata.role"],
    identity["publicMetadata.role"],
    identity["metadata.role"],
    identity.public_metadata?.role,
    identity.publicMetadata?.role,
    identity.metadata?.role,
  ];

  if (!candidateRoles.some(hasAdminRoleValue)) {
    throw new ConvexError("Forbidden: admin only");
  }

  return identity;
}
