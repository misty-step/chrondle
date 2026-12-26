import { gamePreview, previewSize } from "@/components/GamePreview";

export const runtime = "nodejs";
export const alt = "Chrondle Table · Build a timeline with friends. Five stories, 2–12 players.";
export const size = previewSize;
export const contentType = "image/png";

export default function Image() {
  return gamePreview({
    badge: "2–12 PLAYERS",
    label: "Chrondle Table",
    headline: "Build a timeline with\u00a0friends.",
    steps: ["Read the story", "Pick its place in time", "Compare guesses"],
    footer: "Five stories · One phone per player",
  });
}
