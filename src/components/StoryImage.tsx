"use client";
import { useEffect, useState } from "react";
import { editionKey, illustration } from "@/lib/storyArt";

export function StoryImage({
  story,
  year,
  print,
  className = "story-stamp",
}: {
  story: string;
  year?: number;
  print?: string;
  className?: string;
}) {
  // Private Table votes get only an opaque print ID. Older rooms may lack one.
  const key = !print && year !== undefined ? editionKey(year, story) : undefined;
  const [loaded, setLoaded] = useState<{ key: string; id: string }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    fetch("/api/prints/" + key, { signal: controller.signal })
      .then((res) => (res.status === 200 ? res.text() : ""))
      .then((id) => {
        if (!controller.signal.aborted && illustration(id)) setLoaded({ key, id });
      })
      .catch(() => {}); // A missing illustration must never block the game.
    return () => controller.abort();
  }, [key]);
  const id = print ?? (loaded && loaded.key === key ? loaded.id : undefined);
  const backgroundImage = illustration(id);
  if (!backgroundImage) return null;
  return (
    <span aria-hidden="true" data-print={id} className={className} style={{ backgroundImage }} />
  );
}
