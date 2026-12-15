"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";

import { useTodaysPuzzle } from "@/hooks/useTodaysPuzzle";
import { useTodaysOrderPuzzle } from "@/hooks/useTodaysOrderPuzzle";
import { setModePreferenceCookie, type ModeKey } from "@/lib/modePreference";
import { MODES } from "@/lib/modes";
import { Chronometer } from "./Chronometer";
import { playSound } from "@/lib/sound/soundEngine";

// Mode identity lives in the shared registry; the gallery owns its instructions.

type ModeCardConfig = {
  key: ModeKey;
  description: string;
};
const MODE_CARDS: ModeCardConfig[] = [
  {
    key: "classic",
    description: "Pin the year from six historical clues.",
  },
  {
    key: "order",
    description: "Arrange six events in chronological order.",
  },
];

export function GamesGallery() {
  const router = useRouter();
  const { puzzle: classicPuzzle } = useTodaysPuzzle();
  const { puzzle: orderPuzzle } = useTodaysOrderPuzzle();

  const handleSelect = useCallback(
    (mode: ModeKey, route: string) => {
      playSound("whoosh", { volume: 0.3 });
      setModePreferenceCookie(mode);
      router.push(route);
    },
    [router],
  );

  const getPuzzleLabel = (modeKey: ModeKey) => {
    const puzzle = modeKey === "classic" ? classicPuzzle : orderPuzzle;
    return puzzle?.puzzleNumber ? `Puzzle #${puzzle.puzzleNumber}` : null;
  };

  return (
    <main className="almanac">
      <div className="folio-rule">
        <span>Misty Step</span>
        <span>Games of history</span>
      </div>
      <header className="almanac-mast">
        <div>
          <h1>
            Chrondle<span>.</span>
          </h1>
          <p>
            Find the year. <em>Follow the thread.</em>
          </p>
        </div>
        <Chronometer />
      </header>
      <section aria-label="Choose a game" className="almanac-index">
        {MODE_CARDS.map((mode, i) => {
          const info = MODES[mode.key];
          return (
            <button
              key={mode.key}
              type="button"
              onClick={() => handleSelect(mode.key, info.route)}
              aria-label={`Play ${info.label}`}
              aria-describedby={`${mode.key}-description ${mode.key}-puzzle`}
              className={`index-entry ${mode.key}`}
            >
              <span className="folio-no">0{i + 1}</span>
              <span>
                <strong>{info.label}</strong>
                <span id={`${mode.key}-description`}>{mode.description}</span>
              </span>
              <small id={`${mode.key}-puzzle`}>{getPuzzleLabel(mode.key) ?? "Daily puzzle"}</small>
              <span aria-hidden="true">↗</span>
            </button>
          );
        })}
        <a className="index-entry table-entry" href="/table">
          <span className="folio-no">03</span>
          <span>
            <strong>Table</strong>
            <span>Place events together. Bet on your best guess.</span>
          </span>
          <small>2–12 players</small>
          <span aria-hidden="true">↗</span>
        </a>
      </section>
    </main>
  );
}
