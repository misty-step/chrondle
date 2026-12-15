import { formatYear } from "@/lib/displayFormatting";

interface GameInstructionsProps {
  className?: string;
  isGameComplete?: boolean;
  hasWon?: boolean;
  targetYear?: number;
}

export function GameInstructions({ isGameComplete, hasWon, targetYear }: GameInstructionsProps) {
  if (isGameComplete)
    return (
      <header className="outcome-heading">
        <p className="imprint">{hasWon ? "Inside your range" : "Outside your range"}</p>
        <h1>{targetYear ? formatYear(targetYear) : "Puzzle complete"}</h1>
      </header>
    );
  return (
    <h1 className="question">
      When did this <em>happen?</em>
    </h1>
  );
}
