import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../schema";
import { modules } from "../test.setup";
import { api, internal } from "../_generated/api";
import { requireAdmin } from "../lib/auth";

describe("existing-player continuity bridge and admin role claims", () => {
  it("bridges a legacy Clerk user by verified case-insensitive email preserving _id, streaks, plays, clerkId, and Stripe subscription", async () => {
    const t = convexTest(schema, modules);

    const seeded = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {
        clerkId: "user_legacy_clerk_001",
        email: "Veteran.Player@Example.COM",
        username: "historian",
        currentStreak: 19,
        longestStreak: 27,
        lastCompletedDate: "2026-12-18",
        totalPlays: 84,
        perfectGames: 12,
        stripeCustomerId: "cus_veteran_999",
        subscriptionStatus: "active",
        subscriptionPlan: "annual",
        subscriptionEndDate: Date.now() + 86_400_000 * 180,
        updatedAt: 1000,
      });

      const classicPuzzleId = await ctx.db.insert("puzzles", {
        puzzleNumber: 101,
        date: "2026-12-18",
        targetYear: 1969,
        events: ["Apollo 11 lands on the Moon"],
        playCount: 1,
        avgGuesses: 1,
        updatedAt: 1000,
      });

      await ctx.db.insert("plays", {
        userId,
        puzzleId: classicPuzzleId,
        ranges: [{ start: 1965, end: 1975, hintsUsed: 1, score: 90, timestamp: 1000 }],
        totalScore: 90,
        completedAt: 1000,
        updatedAt: 1000,
      });

      const orderPuzzleId = await ctx.db.insert("orderPuzzles", {
        puzzleNumber: 55,
        date: "2026-12-19",
        events: [
          { id: "e1", year: 1776, text: "Event A" },
          { id: "e2", year: 1865, text: "Event B" },
          { id: "e3", year: 1945, text: "Event C" },
          { id: "e4", year: 1969, text: "Event D" },
        ],
        seed: "seed-55",
        updatedAt: 1000,
      });

      return { userId, classicPuzzleId, orderPuzzleId };
    });

    const betterAuthPlayer = t.withIdentity({
      subject: "ba_user_migrated_001",
      email: "veteran.player@example.com",
      emailVerified: true,
    });

    // Even before JIT mutation runs, read queries resolve the existing player record
    const preBridge = await betterAuthPlayer.query(api.users.getCurrentUser, {});
    expect(preBridge?._id).toBe(seeded.userId);
    expect(preBridge?.clerkId).toBe("user_legacy_clerk_001");
    expect(preBridge?.stripeCustomerId).toBe("cus_veteran_999");
    expect(preBridge?.currentStreak).toBe(19);

    // JIT mutation patches authSubject on the existing doc without duplicating the user
    const bridged = await betterAuthPlayer.mutation(api.users.getOrCreateCurrentUser, {});
    expect(bridged._id).toBe(seeded.userId);
    expect(bridged.clerkId).toBe("user_legacy_clerk_001");
    expect(bridged.authSubject).toBe("ba_user_migrated_001");
    expect(bridged.stripeCustomerId).toBe("cus_veteran_999");
    expect(bridged.currentStreak).toBe(19);
    expect(bridged.longestStreak).toBe(27);
    expect(bridged.totalPlays).toBe(84);

    // Zero duplicate users created
    const userCount = await t.run(async (ctx) => (await ctx.db.query("users").collect()).length);
    expect(userCount).toBe(1);

    // Archive access & subscription status stay intact
    expect(await betterAuthPlayer.query(api.users.hasArchiveAccess, {})).toBe(true);
    const subStatus = await betterAuthPlayer.query(api.users.getSubscriptionStatus, {});
    expect(subStatus?.subscriptionStatus).toBe("active");
    expect(subStatus?.subscriptionPlan).toBe("annual");

    // Prior Classic play remains visible under the preserved users._id
    const completed = await betterAuthPlayer.query(api.puzzles.getUserCompletedPuzzles, {
      userId: seeded.userId,
    });
    expect(completed.map((row) => row.puzzleId)).toEqual([seeded.classicPuzzleId]);

    // Bridged player can submit a new Order play without hitting a legacy clerkId mismatch
    const orderResult = await betterAuthPlayer.mutation(api.orderPuzzles.submitOrderPlay, {
      puzzleId: seeded.orderPuzzleId,
      userId: seeded.userId,
      ordering: ["e1", "e2", "e3", "e4"],
      attempts: [
        {
          ordering: ["e1", "e2", "e3", "e4"],
          feedback: ["correct", "correct", "correct", "correct"],
          pairsCorrect: 6,
          totalPairs: 6,
          timestamp: Date.now(),
        },
      ],
      score: { attempts: 1 },
    });
    expect(orderResult).toBeTruthy();

    // New Stripe customer linking works via Better Auth subject
    const linkedId = await t.mutation(internal.users.subscriptions.linkStripeCustomer, {
      authSubject: "ba_user_migrated_001",
      stripeCustomerId: "cus_veteran_999",
    });
    expect(linkedId).toBe(seeded.userId);
  });

  it("refuses to bridge unverified emails or hijack an already-bridged account", async () => {
    const t = convexTest(schema, modules);

    const legacyId = await t.run((ctx) =>
      ctx.db.insert("users", {
        clerkId: "user_legacy_victim",
        email: "victim@example.com",
        currentStreak: 50,
        longestStreak: 50,
        totalPlays: 100,
        perfectGames: 20,
        stripeCustomerId: "cus_victim",
        subscriptionStatus: "active",
        updatedAt: 1000,
      }),
    );

    // Unverified identity claiming victim@example.com MUST NOT see or link to legacy user
    const unverifiedAttacker = t.withIdentity({
      subject: "ba_unverified_attacker",
      email: "victim@example.com",
      emailVerified: false,
    });
    expect(await unverifiedAttacker.query(api.users.getCurrentUser, {})).toBeNull();
    const attackerDoc = await unverifiedAttacker.mutation(api.users.getOrCreateCurrentUser, {});
    expect(attackerDoc._id).not.toBe(legacyId);
    expect(attackerDoc.stripeCustomerId).toBeUndefined();

    // Real verified owner bridges cleanly
    const realOwner = t.withIdentity({
      subject: "ba_real_owner",
      email: "victim@example.com",
      emailVerified: true,
    });
    const ownerDoc = await realOwner.mutation(api.users.getOrCreateCurrentUser, {});
    expect(ownerDoc._id).toBe(legacyId);
    expect(ownerDoc.authSubject).toBe("ba_real_owner");

    // Second verified subject CANNOT steal an already-bridged account
    const secondSubject = t.withIdentity({
      subject: "ba_second_subject",
      email: "victim@example.com",
      emailVerified: true,
    });
    expect(await secondSubject.query(api.users.getCurrentUser, {})).toBeNull();
  });

  it("requireAdmin accepts Better Auth top-level role claim and rejects non-admins", async () => {
    const adminIdentity = await requireAdmin({
      auth: {
        getUserIdentity: async () => ({
          subject: "ba_admin_1",
          email: "admin@example.com",
          role: "admin",
        }),
      },
    });
    expect(adminIdentity.subject).toBe("ba_admin_1");

    await expect(
      requireAdmin({
        auth: {
          getUserIdentity: async () => ({
            subject: "ba_player_1",
            email: "player@example.com",
            role: "user",
          }),
        },
      }),
    ).rejects.toThrow("Forbidden: admin only");
  });

  it("recovers a legacy profile when a blank passkey-only placeholder later verifies the legacy email", async () => {
    const t = convexTest(schema, modules);
    const legacyId = await t.run(async (ctx) =>
      ctx.db.insert("users", {
        clerkId: "user_clerk_returning_99",
        email: "returning@example.com",
        currentStreak: 19,
        longestStreak: 31,
        totalPlays: 84,
        perfectGames: 20,
        stripeCustomerId: "cus_returning_99",
        subscriptionStatus: "active",
        subscriptionPlan: "annual",
        updatedAt: 1000,
      }),
    );

    // Step 1: returning player accidentally creates a passkey-only account first
    const passkeyAuthed = t.withIdentity({
      subject: "ba_passkey_accident_99",
      email: "11111111-2222-3333-4444-555555555555@passkey.invalid",
      emailVerified: false,
    });
    const placeholder = await passkeyAuthed.mutation(api.users.getOrCreateCurrentUser, {});
    expect(placeholder._id).not.toBe(legacyId);
    expect(placeholder.totalPlays).toBe(0);

    // Step 2: player links and verifies their real email from Settings
    const linkedAuthed = t.withIdentity({
      subject: "ba_passkey_accident_99",
      email: "returning@example.com",
      emailVerified: true,
    });
    const recovered = await linkedAuthed.mutation(api.users.getOrCreateCurrentUser, {});
    expect(recovered._id).toBe(legacyId);
    expect(recovered.clerkId).toBe("user_clerk_returning_99");
    expect(recovered.authSubject).toBe("ba_passkey_accident_99");
    expect(recovered.stripeCustomerId).toBe("cus_returning_99");
    expect(recovered.currentStreak).toBe(19);
    expect(recovered.totalPlays).toBe(84);

    // Step 3: subsequent queries resolve the recovered legacy profile directly
    const current = await linkedAuthed.query(api.users.getCurrentUser, {});
    expect(current?._id).toBe(legacyId);
  });
});
