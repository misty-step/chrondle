import { blank, mergeBooks, bookSchema, type Book } from "./atlas";

// Serialize tabs and the one-time move from a guest into an account in the
// same transaction. A failed write leaves both original books intact.
export function persist(
  owner: string,
  delta: Book = blank(),
  claim = false,
  imported = false,
): Promise<Book> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("chrondle-atlas", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("books");
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error("Storage busy"));
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("books", "readwrite");
      const store = tx.objectStore("books");
      const current = store.get(owner);
      const guest = claim && owner !== "guest" ? store.get("guest") : null;
      let result: Book;
      (guest ?? current).onsuccess = () => {
        const stored = bookSchema.parse(current.result ?? blank());
        const inherited = guest?.result
          ? mergeBooks(stored, bookSchema.parse(guest.result))
          : stored;
        result = mergeBooks(inherited, delta);
        if (JSON.stringify(stored) !== JSON.stringify(result)) store.put(result, owner);
        if (guest?.result) store.delete("guest");
        if (claim || imported) store.put(true, "guest-imported");
      };
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export async function needsGuestImport() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("chrondle-atlas", 1);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    const value = db.transaction("books").objectStore("books").get("guest-imported");
    return await new Promise<boolean>((resolve, reject) => {
      value.onsuccess = () => resolve(!value.result);
      value.onerror = () => reject(value.error);
    });
  } finally {
    db.close();
  }
}

export async function sync(owner: string, book: Book, history = false) {
  const res = await fetch("/api/atlas" + (history ? "?history=1" : ""), {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Atlas-Owner": owner },
    body: JSON.stringify(book),
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!res.ok) throw new Error("Atlas offline");
  return bookSchema.parse(await res.json());
}
