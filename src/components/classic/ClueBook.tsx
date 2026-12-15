"use client";
import { StoryImage } from "@/components/StoryImage";
import { useState } from "react";
import { HintIndicator } from "@/components/game/HintIndicator";
import { playSound } from "@/lib/sound/soundEngine";
import { SCORING_CONSTANTS } from "@/lib/scoring";

export function ClueBook({
  events,
  year,
  paid,
  disabled,
  reveal,
}: {
  events: string[];
  year: number;
  paid: number;
  disabled: boolean;
  reveal: () => void;
}) {
  const [selected, select] = useState<number | null>(null);
  const current = selected ?? paid;
  return (
    <>
      <StoryImage year={year} story={events[current]} className="story-engraving vignette" />
      <div className="book-line imprint">
        <span>
          Clue {current + 1} of {events.length}
        </span>
        <span translate="no">{SCORING_CONSTANTS.MAX_SCORES_BY_HINTS[paid]} pts available</span>
      </div>
      <div aria-live="polite" className="leaf">
        <p key={current} className="story-text">
          {events[current]}
        </p>
      </div>
      <div className="turn-line">
        <nav aria-label="Open clues">
          {events.slice(0, paid + 1).map((_, i) => (
            <button
              key={i}
              aria-label={"Read clue " + (i + 1)}
              aria-current={current === i ? "page" : undefined}
              onClick={() => {
                select(i);
                playSound("press");
              }}
            >
              {i + 1}
            </button>
          ))}
        </nav>
        <HintIndicator
          hintsRevealed={paid}
          totalHints={events.length}
          disabled={disabled}
          onRevealHint={() => {
            select(null);
            reveal();
          }}
        />
      </div>
    </>
  );
}
