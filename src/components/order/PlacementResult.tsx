import { useCountdown } from "@/hooks/useCountdown";
import { DiscoveryNote } from "../atlas/DiscoveryNote";
import { StoryImage } from "@/components/StoryImage";
import { chronological, tally } from "@/lib/order/placements";
import { formatYearStandard } from "@/lib/displayFormatting";
import { ReturnTomorrowCard } from "@/components/game/ReturnTomorrowCard";
import type { OrderEvent } from "@/types/orderGameState";

export function PlacementResult({
  result,
  events,
  puzzleNumber,
  isArchive,
  date,
}: {
  result: ReturnType<typeof tally>;
  events: OrderEvent[];
  puzzleNumber: number;
  isArchive?: boolean;
  date?: string;
}) {
  const { timeString } = useCountdown();
  const { points, score, max } = result;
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
        <DiscoveryNote
          edition={{
            mode: "Order",
            number: puzzleNumber,
            date,
            archive: !!isArchive,
            stories: events.map(({ text, year }) => ({ text, year })),
            order: { points },
          }}
          card={{
            mode: "Order",
            number: puzzleNumber,
            archive: isArchive,
            summary: score + " of " + max + " correct",
            detail: points.map((p) => (p ? "✓" : "×")).join("  "),
          }}
        />
      </header>
      <div className="timeline">
        {chronological(events).map((event) => {
          const i = events.indexOf(event);
          return (
            <p key={event.id}>
              <b>{formatYearStandard(event.year)}</b>
              <StoryImage story={event.text} year={event.year} />
              {event.text}
              <small>{!i ? "Anchor" : points[i - 1] ? "Hit" : "Miss"}</small>
            </p>
          );
        })}
      </div>
      {!isArchive && <ReturnTomorrowCard timeString={timeString} mode="order" />}
    </div>
  );
}
