import type { ResolvingMetadata } from "next";
import { pageMetadata } from "@/lib/site";
// Server component: renders the Classic Chrondle experience.
// No SSR preload - GameIsland fetches puzzle by local date client-side.

import { GameIsland } from "@/components/GameIsland";

export function generateMetadata(_: unknown, parent: ResolvingMetadata) {
  return pageMetadata(
    parent,
    "/classic",
    "Classic · Guess the year · Chrondle",
    "Find the exact year from up to six historical clues. Make unlimited guesses and follow earlier or later feedback.",
  );
}

export default function ClassicPage() {
  return <GameIsland />;
}
