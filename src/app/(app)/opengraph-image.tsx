import { gamePreview, previewSize } from "@/components/GamePreview";

export const runtime = "nodejs";
export const alt = "Chrondle daily history puzzle preview";
export const size = previewSize;
export const contentType = "image/png";

export default function Image() {
  return gamePreview({
    badge: "FREE DAILY GAME",
    label: "Daily history puzzle",
    headline: "Read the clues. Guess the year.",
    steps: ["One real event", "Six clues", "Find the exact year"],
    footer: "One real event per day",
  });
}
