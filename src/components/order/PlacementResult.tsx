import { useCountdown } from "@/hooks/useCountdown";
import { useWebShare } from "@/hooks/useWebShare";
import { chronological, tally } from "@/lib/order/placements";
import { formatYearStandard } from "@/lib/displayFormatting";
import { ReturnTomorrowCard } from "@/components/game/ReturnTomorrowCard";
import type { OrderEvent } from "@/types/orderGameState";

export function PlacementResult({
  result,
  events,
  puzzleNumber,
  isArchive,
}: {
  result: ReturnType<typeof tally>;
  events: OrderEvent[];
  puzzleNumber: number;
  isArchive?: boolean;
}) {
  const { timeString } = useCountdown();
  const { share, isSharing, lastShareSuccess, shareMethod } = useWebShare();
  const { points, score, max } = result;
  const path = isArchive ? "/archive/order/" + puzzleNumber : "/order";
  const shareText = [
    "Chrondle Order #" + puzzleNumber,
    points.map((p) => (p ? "🟩" : "⬜")).join("") + " " + score + "/" + max,
    "https://chrondle.app" + path,
  ].join("\n");
  return (
    <div className="order results">
      <header className="outcome-heading">
        <p className="imprint">{score === max ? "Perfect timeline" : "Timeline complete"}</p>
        <h1>
          {score} <em>/ {max}</em>
        </h1>
        <p>
          {points.filter(Boolean).length} of {points.length} stories placed correctly
        </p>
        <button className="ink-btn" disabled={isSharing} onClick={() => void share(shareText)}>
          Share result
        </button>
        {lastShareSuccess !== null && (
          <p role="status">
            {lastShareSuccess
              ? shareMethod === "webshare"
                ? "Shared"
                : "Copied to clipboard"
              : "Couldn’t share. Try again."}
          </p>
        )}
      </header>
      <div className="timeline">
        {chronological(events).map((event) => {
          const i = events.indexOf(event);
          return (
            <p key={event.id}>
              <b>{formatYearStandard(event.year)}</b>
              {event.text}
              <small>
                {!i ? "Anchor" : points[i - 1] ? "+" + i + (i === 1 ? " pt" : " pts") : "Miss"}
              </small>
            </p>
          );
        })}
      </div>
      {!isArchive && <ReturnTomorrowCard timeString={timeString} mode="order" />}
    </div>
  );
}
