"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAppAuth } from "@/lib/auth/client";
import { blank, mergeBooks, type Book } from "@/lib/atlas";
import type { ConvexReactClient } from "convex/react";
import { persist, sync, needsGuestImport } from "@/lib/atlasStore";

type Shelf = {
  book: Book;
  ready: boolean;
  notice: string;
  signed: boolean;
  save: (delta: Book, history?: boolean) => void;
};
const AtlasContext = createContext<Shelf>({
  book: blank(),
  ready: false,
  notice: "",
  signed: false,
  save: () => {},
});
export const useAtlas = () => useContext(AtlasContext);

export function AtlasProvider({
  children,
  client,
}: {
  children: ReactNode;
  client: ConvexReactClient;
}) {
  const { userId, isLoaded } = useAppAuth();
  const owner = isLoaded ? (userId ?? "guest") : null;
  const [snapshot, setSnapshot] = useState<{ owner: string; book: Book; notice: string }>();
  const book = snapshot?.owner === owner ? snapshot.book : undefined;
  const current = useRef(owner);
  const save = useCallback(
    (delta: Book, history = false) => {
      if (!owner) return;
      function show(incoming: Book, notice = "") {
        if (current.current !== owner) return;
        setSnapshot((prev) => ({
          owner: owner!,
          book: prev?.owner === owner ? mergeBooks(prev.book, incoming) : incoming,
          notice,
        }));
      }
      void (async () => {
        let local: Book;
        let notice = "";
        try {
          local = await persist(owner, delta);
        } catch {
          local = delta;
          notice = "Device storage unavailable.";
        }
        show(local, notice);
        if (current.current !== owner) return;
        if (owner === "guest") {
          if (history)
            try {
              if (await needsGuestImport()) {
                const { earlierGames } = await import("@/lib/guestAtlas");
                const legacy = await earlierGames(client);
                if (current.current === owner) show(await persist(owner, legacy, false, true));
              }
            } catch {
              show(local, notice || "Earlier games will load when you return.");
            }
          return;
        }
        try {
          const remote = await sync(owner, local, history);
          show(remote, notice);
          await persist(owner, remote);
        } catch {
          show(local, notice || "Saved on this device. Sync will retry when you return.");
        }
      })();
    },
    [owner, client],
  );
  useEffect(() => {
    current.current = owner;
    if (!owner) return;
    const read = async () => {
      try {
        const value = await persist(owner, blank(), owner !== "guest");
        if (current.current !== owner) return;
        setSnapshot((prev) => ({
          owner,
          book: prev?.owner === owner ? mergeBooks(prev.book, value) : value,
          notice: "",
        }));
        if (owner !== "guest" && value.editions.length) save(blank());
      } catch {
        setSnapshot({ owner, book: blank(), notice: "Device storage unavailable." });
      }
    };
    void read();
    let last = Date.now();
    const refresh = (event: Event) => {
      if (document.visibilityState !== "visible") return;
      if (owner !== "guest" && event.type !== "online" && Date.now() - last < 60000) return;
      last = Date.now();
      save(blank());
    };
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current.current = null;
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [owner, save]);
  const value = useMemo(
    () => ({
      book: book ?? blank(),
      ready: !!book,
      notice: book ? (snapshot?.notice ?? "") : "",
      signed: !!userId,
      save,
    }),
    [book, snapshot?.notice, userId, save],
  );
  return <AtlasContext.Provider value={value}>{children}</AtlasContext.Provider>;
}
