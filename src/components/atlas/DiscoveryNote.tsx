"use client";
import Link from "next/link";
import { useEffect } from "react";
import {
  editionSchema,
  century,
  centuryName,
  distinction,
  idOf,
  keyOf,
  pair,
  type Edition,
} from "@/lib/atlas";
import { playSound } from "@/lib/sound/soundEngine";
import { ShareSheet } from "@/components/ShareSheet";
import type { CardData } from "@/lib/scorecard";
import { useAtlas } from "./AtlasProvider";

const reasons = {
  Bullseye: "Exactly right on your first guess.",
  Historian: "One clue, three guesses or fewer.",
  "Close Call": "Your first guess was within five years.",
  "Perfect Order": "Five stories in the right place.",
  "Perfect Pair": "A perfect Order and a Bullseye or Historian on the same day.",
};
export function DiscoveryNote({ edition, card }: { edition: Edition; card?: CardData }) {
  const { book, ready, save, notice } = useAtlas();
  const record = JSON.stringify(edition);
  useEffect(() => {
    if (!ready) return;
    const parsed = editionSchema.safeParse(JSON.parse(record));
    if (parsed.success) save({ editions: [parsed.data], marks: {} });
  }, [ready, save, record]);
  const mark = distinction(edition);
  const paired = pair(edition, book);
  const seal = paired ? "Perfect Pair" : mark;
  const other = book.editions.filter((e) => idOf(e) !== idOf(edition));
  const first = edition.stories[0];
  const sameYear = other.some((e) => e.stories.some((s) => s.year === first.year));
  const newCentury = !other.some((e) =>
    e.stories.some((s) => century(s.year) === century(first.year)),
  );
  const note = sameYear
    ? "Another story from this year"
    : newCentury
      ? "Your first visit to the " + centuryName(century(first.year))
      : "Explore these stories";
  return (
    <>
      {seal && (
        <div className="merit">
          <span aria-hidden="true">✦</span>
          <div>
            <b>{seal}</b>
            <small>{reasons[seal]}</small>
          </div>
        </div>
      )}
      {card && <ShareSheet data={{ ...card, seal: paired ? mark + " · Perfect Pair" : mark }} />}
      <Link
        className="discovery-note"
        href={"/atlas#" + keyOf(first)}
        onClick={() => playSound("deal")}
      >
        <span className="imprint">Atlas of Time</span>
        <span>{note}</span>
      </Link>
      {notice && <small>{notice}</small>}
    </>
  );
}
