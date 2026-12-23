import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { mutation, internalMutation, type MutationCtx } from "../_generated/server";
import { mergeStreaks } from "../lib/streakCalculation";
import {
  findUnlinkedLegacyUserByVerifiedEmail,
  findUserByIdentity,
  findUserBySubject,
  getAuthenticatedUser,
  getVerifiedIdentityEmail,
  isPlaceholderEmail,
} from "./helpers";

/**
 * Give one player's games to another account of the same player. Where both have
 * the same puzzle the target's finished game stands; an unfinished one gives way
 * to a finished one. Rows change owner and are never deleted.
 */
async function movePlays(ctx: MutationCtx, from: Id<"users">, to: Id<"users">): Promise<void> {
  const classic = await ctx.db
    .query("plays")
    .withIndex("by_user", (q) => q.eq("userId", from))
    .collect();
  for (const play of classic) {
    const own = await ctx.db
      .query("plays")
      .withIndex("by_user_puzzle", (q) => q.eq("userId", to).eq("puzzleId", play.puzzleId))
      .first();
    if (own && (own.completedAt || !play.completedAt)) continue;
    if (own) await ctx.db.patch(own._id, { userId: from });
    await ctx.db.patch(play._id, { userId: to });
  }

  const order = await ctx.db
    .query("orderPlays")
    .withIndex("by_user", (q) => q.eq("userId", from))
    .collect();
  for (const play of order) {
    const own = await ctx.db
      .query("orderPlays")
      .withIndex("by_user_puzzle", (q) => q.eq("userId", to).eq("puzzleId", play.puzzleId))
      .first();
    if (own && (own.completedAt || !play.completedAt)) continue;
    if (own) await ctx.db.patch(own._id, { userId: from });
    await ctx.db.patch(play._id, { userId: to });
  }
}

/**
 * Create a new user (internal version).
 * Returns existing user ID if user already exists.
 */
export const createUser = internalMutation({
  args: {
    clerkId: v.string(),
    email: v.string(),
  },
  handler: async (ctx, { clerkId, email }) => {
    const existing = await findUserBySubject(ctx, clerkId);
    if (existing) {
      return existing._id;
    }

    const userId = await ctx.db.insert("users", {
      clerkId,
      authSubject: clerkId,
      email: email.trim().toLowerCase(),
      username: undefined,
      currentStreak: 0,
      longestStreak: 0,
      totalPlays: 0,
      perfectGames: 0,
      updatedAt: Date.now(),
    });

    return userId;
  },
});

/**
 * Get or create current user (JIT user creation + existing-player continuity bridge).
 *
 * - If the verified identity matches an existing `authSubject`, `clerkId`, or
 *   unlinked legacy account via verified email, preserves `users._id`, legacy
 *   `clerkId`, streaks, plays, and `stripeCustomerId` and binds `authSubject`.
 * - Otherwise inserts a new player record.
 */
export const getOrCreateCurrentUser = mutation({
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated - cannot create user without verified identity");
    }

    try {
      const existingUser = await findUserByIdentity(ctx, identity);

      if (existingUser) {
        // Recovery path: if a returning player first created an empty passkey-only
        // placeholder account and later linked + verified their real legacy email,
        // transfer `authSubject` onto the unlinked legacy profile cleanly.
        const verifiedEmail = getVerifiedIdentityEmail(identity);
        if (
          verifiedEmail &&
          isPlaceholderEmail(existingUser.email) &&
          !existingUser.stripeCustomerId &&
          existingUser.totalPlays === 0
        ) {
          const legacyMatch = await findUnlinkedLegacyUserByVerifiedEmail(ctx, identity);
          if (legacyMatch && legacyMatch._id !== existingUser._id && !legacyMatch.authSubject) {
            await ctx.db.patch(existingUser._id, {
              authSubject: undefined,
              clerkId: `superseded:${existingUser._id}`,
              updatedAt: Date.now(),
            });
            // The placeholder may already hold a streak merged from this device.
            const streak = mergeStreaks(legacyMatch, existingUser);
            await ctx.db.patch(legacyMatch._id, {
              authSubject: identity.subject,
              currentStreak: streak.currentStreak,
              lastCompletedDate: streak.lastCompletedDate,
              longestStreak: Math.max(
                legacyMatch.longestStreak,
                existingUser.longestStreak,
                streak.longestRun,
              ),
              updatedAt: Date.now(),
            });
            await movePlays(ctx, existingUser._id, legacyMatch._id);
            const recovered = await ctx.db.get(legacyMatch._id);
            if (recovered) return recovered;
          } else {
            await ctx.db.patch(existingUser._id, {
              email: verifiedEmail,
              updatedAt: Date.now(),
            });
            const updated = await ctx.db.get(existingUser._id);
            if (updated) return updated;
          }
        }

        // Only bridge when a returning legacy account matches via verified email
        // under a new Better Auth subject; leave direct subject matches untouched.
        if (
          existingUser.authSubject !== identity.subject &&
          existingUser.clerkId !== identity.subject
        ) {
          await ctx.db.patch(existingUser._id, {
            authSubject: identity.subject,
            updatedAt: Date.now(),
          });
          const bridged = await ctx.db.get(existingUser._id);
          if (bridged) return bridged;
        }
        return existingUser;
      }

      let email = `${identity.subject}@placeholder.local`;
      if (typeof identity.email === "string" && identity.email.trim()) {
        email = identity.email.trim().toLowerCase();
      }

      let username: string | undefined = undefined;
      if (typeof identity.nickname === "string" && identity.nickname.trim()) {
        username = identity.nickname.trim();
      } else if (typeof identity.firstName === "string" && identity.firstName.trim()) {
        username = identity.firstName.trim();
      } else if (typeof identity.name === "string" && identity.name.trim()) {
        username = identity.name.trim();
      }

      const userId = await ctx.db.insert("users", {
        clerkId: identity.subject,
        authSubject: identity.subject,
        email,
        username,
        currentStreak: 0,
        longestStreak: 0,
        totalPlays: 0,
        perfectGames: 0,
        updatedAt: Date.now(),
      });

      const newUser = await ctx.db.get(userId);
      if (!newUser) {
        throw new Error("Failed to retrieve newly created user record");
      }

      return newUser;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error("[getOrCreateCurrentUser] Failed to create user:", {
        error: errorMessage,
        subject: identity.subject,
        identityKeys: Object.keys(identity),
        timestamp: new Date().toISOString(),
      });

      throw new Error(`User creation failed: ${errorMessage}`);
    }
  },
});

/**
 * Update authenticated user's display name.
 */
export const updateUsername = mutation({
  args: {
    username: v.string(),
  },
  handler: async (ctx, { username }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated");
    }

    const user = await getAuthenticatedUser(ctx);
    if (!user) {
      throw new Error("User not found");
    }

    await ctx.db.patch(user._id, {
      username,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});
