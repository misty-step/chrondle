import { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

const PLACEHOLDER_EMAIL_DOMAINS = ["@passkey.invalid", "@placeholder.local"] as const;

type IdentityLike = {
  subject: string;
  email?: string;
  emailVerified?: boolean;
  [key: string]: unknown;
};

/**
 * Extracts a real, lowercase email only when the identity provider has verified
 * ownership of that address. Prevents unverified or placeholder addresses from
 * ever bridging onto an existing player account.
 */
export function getVerifiedIdentityEmail(identity: IdentityLike): string | null {
  if (typeof identity.email !== "string") return null;
  const trimmed = identity.email.trim().toLowerCase();
  if (!trimmed || !trimmed.includes("@")) return null;
  if (PLACEHOLDER_EMAIL_DOMAINS.some((suffix) => trimmed.endsWith(suffix))) {
    return null;
  }
  const verified = identity.emailVerified === true || identity["email_verified"] === true;
  return verified ? trimmed : null;
}

/** Checks whether a user record already belongs to the given external auth subject. */
export function matchesUserSubject(user: Doc<"users">, subject: string): boolean {
  return user.authSubject === subject || user.clerkId === subject;
}

/**
 * Resolves a user document by external subject (`authSubject` first, then legacy `clerkId`).
 * Used by verified internal webhooks (e.g. Stripe `client_reference_id`).
 */
export async function findUserBySubject(
  ctx: QueryCtx | MutationCtx,
  subject: string,
): Promise<Doc<"users"> | null> {
  const byAuthSubject = await ctx.db
    .query("users")
    .withIndex("by_auth_subject", (q) => q.eq("authSubject", subject))
    .first();
  if (byAuthSubject) return byAuthSubject;

  return ctx.db
    .query("users")
    .withIndex("by_clerk", (q) => q.eq("clerkId", subject))
    .first();
}

export function isPlaceholderEmail(email?: string | null): boolean {
  if (!email) return true;
  const trimmed = email.trim().toLowerCase();
  return PLACEHOLDER_EMAIL_DOMAINS.some((suffix) => trimmed.endsWith(suffix));
}

export async function findUnlinkedLegacyUserByVerifiedEmail(
  ctx: QueryCtx | MutationCtx,
  identity: IdentityLike,
): Promise<Doc<"users"> | null> {
  const verifiedEmail = getVerifiedIdentityEmail(identity);
  if (!verifiedEmail) return null;

  const rawEmail = typeof identity.email === "string" ? identity.email.trim() : verifiedEmail;
  const exactMatch = await ctx.db
    .query("users")
    .withIndex("by_email", (q) => q.eq("email", rawEmail))
    .first();
  if (exactMatch && (!exactMatch.authSubject || exactMatch.authSubject === identity.subject)) {
    return exactMatch;
  }

  if (verifiedEmail !== rawEmail) {
    const lowerMatch = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", verifiedEmail))
      .first();
    if (lowerMatch && (!lowerMatch.authSubject || lowerMatch.authSubject === identity.subject)) {
      return lowerMatch;
    }
  }

  // Case-insensitive fallback for legacy rows stored with mixed-case email.
  // Only executes once for an unlinked legacy player before `authSubject` is patched.
  const allUsers = await ctx.db.query("users").collect();
  for (const candidate of allUsers) {
    if (
      candidate.email.trim().toLowerCase() === verifiedEmail &&
      (!candidate.authSubject || candidate.authSubject === identity.subject)
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolves account ownership strictly from a verified JWT identity.
 *
 * Continuity lookup order:
 * 1. Exact `by_auth_subject` match (Better Auth users & already-bridged legacy users)
 * 2. Exact `by_clerk` match (transition Clerk tokens & unbridged matching subjects)
 * 3. Verified-email continuity bridge (`by_email`, plus case-insensitive fallback)
 *    ONLY for unlinked legacy rows (`!doc.authSubject`), preserving existing
 *    `users._id`, streaks, plays, `stripeCustomerId`, and legacy `clerkId`.
 */
export async function findUserByIdentity(
  ctx: QueryCtx | MutationCtx,
  identity: IdentityLike,
): Promise<Doc<"users"> | null> {
  const direct = await findUserBySubject(ctx, identity.subject);
  if (direct) return direct;

  return findUnlinkedLegacyUserByVerifiedEmail(ctx, identity);
}

/** Resolve account ownership only from the verified identity. */
export async function getAuthenticatedUser(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return findUserByIdentity(ctx, identity);
}

/**
 * Check if a user has archive access based on subscription state
 *
 * Access granted when ANY of these conditions are met:
 * 1. Active subscription (status = "active") within period
 * 2. Trialing subscription (status = "trialing") within period
 * 3. Canceled but within grace period (paid through end of billing cycle)
 * 4. Active trial (trialEndsAt in future, regardless of subscription status)
 */
export function checkArchiveAccess(user: Doc<"users">): boolean {
  const now = Date.now();

  if (user.trialEndsAt && user.trialEndsAt > now) {
    return true;
  }

  const isActiveOrTrialing =
    (user.subscriptionStatus === "active" || user.subscriptionStatus === "trialing") &&
    (!user.subscriptionEndDate || user.subscriptionEndDate > now);

  if (isActiveOrTrialing) {
    return true;
  }

  const isCanceledWithGracePeriod =
    user.subscriptionStatus === "canceled" &&
    user.subscriptionEndDate !== undefined &&
    user.subscriptionEndDate > now;

  if (isCanceledWithGracePeriod) {
    return true;
  }

  return false;
}
