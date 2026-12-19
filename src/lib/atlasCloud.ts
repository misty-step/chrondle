import { blank, bookSchema, mergeBooks, type Book } from "./atlas";

export type AtlasBucket = {
  get: (key: string) => Promise<{ etag: string; json: () => Promise<unknown> } | null>;
  put: (
    key: string,
    data: string,
    opts: { onlyIf: { etagMatches: string } | Headers },
  ) => Promise<unknown>;
};

// This is a private keepsake. Nothing in it can update scores, grant archive
// access, or publish information to another account.
//
// Continuity: returning players migrating from legacy accounts keep their
// pre-migration R2 object intact at `v1/<legacyUser>`. When `legacyUser` differs
// from `user`, we read-fallback from `v1/<legacyUser>` and merge it into the
// canonical `v1/<user>` object without ever deleting the legacy object.
export async function saveBook(
  bucket: AtlasBucket,
  user: string,
  changes: Book,
  legacyUser?: string | null,
  /** Optional key namespace prefix (e.g. "preview/") so non-production environments stay isolated from live v1/ objects. */
  prefix = "",
) {
  const key = prefix + "v1/" + user;
  const fallbackKey = legacyUser && legacyUser !== user ? prefix + "v1/" + legacyUser : null;

  let legacyBook: Book | null = null;
  if (fallbackKey) {
    const legacyFile = await bucket.get(fallbackKey);
    if (legacyFile) {
      legacyBook = bookSchema.parse(await legacyFile.json());
    }
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    const file = await bucket.get(key);
    const current = file ? bookSchema.parse(await file.json()) : blank();
    const base = legacyBook ? mergeBooks(legacyBook, current) : current;
    const next = mergeBooks(base, changes);
    const data = JSON.stringify(next);
    if (file && data === JSON.stringify(current)) return current;
    if (!file && !legacyBook && data === JSON.stringify(blank())) return current;
    if (new TextEncoder().encode(data).length > 12_000_000) throw new Error("Atlas size limit");
    const onlyIf = file ? { etagMatches: file.etag } : new Headers({ "If-None-Match": "*" });
    if (await bucket.put(key, data, { onlyIf })) return next;
  }
  throw new Error("Concurrent updates");
}
