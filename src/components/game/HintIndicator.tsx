"use client";

import { SCORING_CONSTANTS } from "@/lib/scoring";
import { playSound } from "@/lib/sound/soundEngine";

interface HintIndicatorProps {
  hintsRevealed: number;
  totalHints: number;
  onRevealHint: () => void;
  disabled?: boolean;
  className?: string;
}

export function HintIndicator({
  hintsRevealed,
  totalHints,
  onRevealHint,
  disabled,
}: HintIndicatorProps) {
  const cost = SCORING_CONSTANTS.HINT_COSTS[hintsRevealed];
  return hintsRevealed + 1 < totalHints ? (
    <button
      className="page-turn"
      disabled={disabled}
      onClick={() => {
        playSound("whoosh");
        onRevealHint();
      }}
    >
      <span>Next clue →</span>
      <small>−{cost} max pts</small>
    </button>
  ) : (
    <span className="imprint">All clues open</span>
  );
}
