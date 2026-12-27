"use client";
import { useEffect, useState } from "react";
import { editionKey, illustration } from "@/lib/storyArt";

// The plate, index and reader often ask for the same tiny print reference
// together. Keep successful lookups for this page, never cache a missing print.
const lookups = new Map<string, Promise<string>>();
function lookup(key: string) {
  const pending = lookups.get(key);
  if (pending) return pending;
  const request = fetch("/api/prints/" + key, { keepalive: true })
    .then((res) => (res.status === 200 ? res.text() : ""))
    .catch(() => "")
    .then((id) => {
      if (!illustration(id)) lookups.delete(key);
      return id;
    });
  if (lookups.size >= 512) lookups.delete(lookups.keys().next().value!);
  lookups.set(key, request);
  return request;
}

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
    let current = true;
    void lookup(key).then((id) => {
      if (current) setLoaded({ key, id });
    });
    return () => {
      current = false;
    };
  }, [key]);
  const id = print ?? (loaded && loaded.key === key ? loaded.id : undefined);
  const backgroundImage = illustration(id);
  // Reserve the full plate while the opaque lookup is in flight. A confirmed
  // miss still leaves just the story, including in older archive editions.
  if (!backgroundImage) {
    return key && loaded?.key !== key ? (
      <span aria-hidden="true" data-print-pending="" className={className} />
    ) : null;
  }
  return (
    <span aria-hidden="true" data-print={id} className={className} style={{ backgroundImage }} />
  );
}
