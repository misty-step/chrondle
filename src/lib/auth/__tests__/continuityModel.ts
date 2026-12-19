import assert from "node:assert/strict";
import { checkProperty, gen } from "@anomaly/tear/pbt";
import { saveBook, type AtlasBucket } from "../../atlasCloud";
import { blank, type Book } from "../../atlas";
import { getVerifiedIdentityEmail } from "../../../../convex/users/helpers";

interface UserRecord {
  id: string;
  clerkId: string;
  authSubject?: string;
  email: string;
  streak: number;
  stripeCustomerId?: string;
}

interface ContinuityAction {
  kind: "verified_signin" | "unverified_signin" | "passkey_only" | "atlas_save" | "stripe_link";
  actor: "alice" | "bob" | "carol";
  subject: string;
  upperEmail: boolean;
  editionNumber: number;
}

const actionGen = gen.array(
  gen.record({
    kind: gen.constantFrom(
      "verified_signin",
      "unverified_signin",
      "passkey_only",
      "atlas_save",
      "stripe_link",
    ),
    actor: gen.constantFrom("alice", "bob", "carol"),
    subject: gen.constantFrom("ba_s1", "ba_s2", "ba_s3", "ba_s4"),
    upperEmail: gen.bool(),
    editionNumber: gen.int({ min: 1, max: 40 }),
  }),
  { minLength: 1, maxLength: 18 },
);

const LEGACY_SEEDS: Record<
  "alice" | "bob" | "carol",
  { clerkId: string; email: string; streak: number; stripeCustomerId?: string }
> = {
  alice: {
    clerkId: "user_legacy_alice",
    email: "Alice@Example.com",
    streak: 14,
    stripeCustomerId: "cus_alice_live",
  },
  bob: {
    clerkId: "user_legacy_bob",
    email: "bob@example.com",
    streak: 7,
  },
  carol: {
    clerkId: "user_legacy_carol",
    email: "Carol@Example.com",
    streak: 31,
    stripeCustomerId: "cus_carol_live",
  },
};

function makeMemoryBucket(): { bucket: AtlasBucket; files: Map<string, string> } {
  const files = new Map<string, string>();
  let version = 0;
  const bucket: AtlasBucket = {
    get: async (key) =>
      files.has(key)
        ? { etag: `v${version}`, json: async () => JSON.parse(files.get(key)!) }
        : null,
    put: async (key, data) => {
      version += 1;
      files.set(key, data);
      return true;
    },
  };
  return { bucket, files };
}

function resolveOrProvision(
  users: UserRecord[],
  identity: { subject: string; email?: string; emailVerified?: boolean },
): UserRecord {
  const byAuthSubject = users.find((u) => u.authSubject === identity.subject);
  if (byAuthSubject) return byAuthSubject;

  const byClerk = users.find((u) => u.clerkId === identity.subject);
  if (byClerk) return byClerk;

  const verifiedEmail = getVerifiedIdentityEmail(identity);
  if (verifiedEmail) {
    const legacy = users.find(
      (u) =>
        u.email.trim().toLowerCase() === verifiedEmail &&
        (!u.authSubject || u.authSubject === identity.subject),
    );
    if (legacy) {
      legacy.authSubject = identity.subject;
      return legacy;
    }
  }

  const created: UserRecord = {
    id: `user_row_${users.length + 1}`,
    clerkId: identity.subject,
    authSubject: identity.subject,
    email: identity.email?.trim().toLowerCase() || `${identity.subject}@placeholder.local`,
    streak: 0,
  };
  users.push(created);
  return created;
}

export async function runContinuityTearModel(replay?: string) {
  return checkProperty(
    {
      name: "chrondle-account-continuity",
      seed: 20261219,
      maxRuns: 120,
      replay,
    },
    actionGen,
    async (actions: ContinuityAction[]) => {
      const users: UserRecord[] = Object.entries(LEGACY_SEEDS).map(([key, seed]) => ({
        id: `legacy_${key}`,
        clerkId: seed.clerkId,
        email: seed.email,
        streak: seed.streak,
        stripeCustomerId: seed.stripeCustomerId,
      }));
      const { bucket, files } = makeMemoryBucket();

      for (const actor of ["alice", "carol"] as const) {
        const legacyBook: Book = {
          editions: [
            {
              mode: "Classic",
              number: LEGACY_SEEDS[actor].streak,
              archive: false,
              stories: [{ year: 1969, text: `Legacy discovery for ${actor}` }],
            },
          ],
          marks: {},
        };
        files.set(`v1/${LEGACY_SEEDS[actor].clerkId}`, JSON.stringify(legacyBook));
      }

      const claimedSubjectByLegacyId = new Map<string, string>();
      const expectedLegacyCustomer = new Map<string, string | undefined>(
        users.map((u) => [u.id, u.stripeCustomerId]),
      );

      for (const action of actions) {
        const seed = LEGACY_SEEDS[action.actor];
        const email = action.upperEmail ? seed.email.toUpperCase() : seed.email.toLowerCase();

        if (action.kind === "verified_signin") {
          const doc = resolveOrProvision(users, {
            subject: action.subject,
            email,
            emailVerified: true,
          });

          const legacyId = `legacy_${action.actor}`;
          const priorOwner = claimedSubjectByLegacyId.get(legacyId);
          if (priorOwner && priorOwner !== action.subject) {
            assert.notEqual(doc.id, legacyId, "already-bridged account must never be hijacked");
          } else if (doc.id === legacyId) {
            claimedSubjectByLegacyId.set(legacyId, action.subject);
            assert.equal(doc.clerkId, seed.clerkId);
            assert.equal(doc.streak, seed.streak);
            if (seed.stripeCustomerId) {
              assert.equal(doc.stripeCustomerId, seed.stripeCustomerId);
            }
          }
        } else if (action.kind === "unverified_signin") {
          const alreadyOwned = users.find((u) => u.authSubject === action.subject);
          const doc = resolveOrProvision(users, {
            subject: action.subject,
            email,
            emailVerified: false,
          });
          if (!alreadyOwned) {
            assert.equal(
              doc.id.startsWith("legacy_"),
              false,
              "unverified email must never bridge onto a legacy account",
            );
          }
        } else if (action.kind === "passkey_only") {
          const alreadyOwned = users.find((u) => u.authSubject === action.subject);
          const doc = resolveOrProvision(users, {
            subject: action.subject,
            email: `${action.subject}@passkey.invalid`,
            emailVerified: false,
          });
          if (!alreadyOwned) {
            assert.equal(
              doc.id.startsWith("legacy_"),
              false,
              "passkey-only placeholder must never match a legacy account",
            );
          }
        } else if (action.kind === "atlas_save") {
          const owner = users.find((u) => u.authSubject === action.subject);
          if (!owner) continue;
          const delta: Book = {
            editions: [
              {
                mode: "Classic",
                number: action.editionNumber + 100,
                archive: false,
                stories: [{ year: 1800 + action.editionNumber, text: "New keepsake" }],
              },
            ],
            marks: {},
          };
          const legacyId = owner.clerkId !== action.subject ? owner.clerkId : null;
          const saved = await saveBook(bucket, action.subject, delta, legacyId);
          if (legacyId && files.has(`v1/${legacyId}`)) {
            assert.equal(files.has(`v1/${legacyId}`), true);
            const legacyParsed = JSON.parse(files.get(`v1/${legacyId}`)!) as Book;
            for (const legacyEdition of legacyParsed.editions) {
              assert.equal(
                saved.editions.some(
                  (ed) => ed.mode === legacyEdition.mode && ed.number === legacyEdition.number,
                ),
                true,
                "legacy Atlas keepsake must be preserved in merged output",
              );
            }
          }
        } else if (action.kind === "stripe_link") {
          const owner = users.find(
            (u) => u.authSubject === action.subject || u.clerkId === action.subject,
          );
          if (!owner) continue;
          const targetCustomer = owner.stripeCustomerId ?? `cus_new_${action.subject}`;
          if (!owner.stripeCustomerId) {
            owner.stripeCustomerId = targetCustomer;
            expectedLegacyCustomer.set(owner.id, targetCustomer);
          }
          assert.equal(owner.stripeCustomerId, expectedLegacyCustomer.get(owner.id));
        }

        for (const [actor, legacySeed] of Object.entries(LEGACY_SEEDS)) {
          const row = users.find((u) => u.id === `legacy_${actor}`)!;
          assert.equal(row.clerkId, legacySeed.clerkId);
          assert.equal(row.streak, legacySeed.streak);
          if (legacySeed.stripeCustomerId) {
            assert.equal(row.stripeCustomerId, legacySeed.stripeCustomerId);
          }
        }

        const subjects = users.map((u) => u.authSubject).filter(Boolean);
        assert.equal(new Set(subjects).size, subjects.length);
      }

      assert.deepEqual(blank().editions, []);
    },
  );
}
