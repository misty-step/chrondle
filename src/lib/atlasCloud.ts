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
export async function saveBook(bucket: AtlasBucket, user: string, changes: Book) {
  const key = "v1/" + user;
  for (let attempt = 0; attempt < 4; attempt++) {
    const file = await bucket.get(key);
    const old = file ? bookSchema.parse(await file.json()) : blank();
    const next = mergeBooks(old, changes);
    const data = JSON.stringify(next);
    if (data === JSON.stringify(old)) return old;
    if (new TextEncoder().encode(data).length > 12_000_000) throw new Error("Atlas size limit");
    const onlyIf = file ? { etagMatches: file.etag } : new Headers({ "If-None-Match": "*" });
    if (await bucket.put(key, data, { onlyIf })) return next;
  }
  throw new Error("Concurrent updates");
}
