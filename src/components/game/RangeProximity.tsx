import { computeProximityScale } from "@/lib/proximityScale";
import { formatYear } from "@/lib/displayFormatting";

export function RangeProximity({
  rangeStart,
  rangeEnd,
  targetYear,
}: {
  rangeStart: number;
  rangeEnd: number;
  targetYear?: number;
}) {
  const scale = computeProximityScale({ rangeStart, rangeEnd, targetYear });
  if (scale.axisStart === scale.axisEnd) return null;
  return (
    <figure
      className="measurement"
      aria-label={"Your range from " + formatYear(rangeStart) + " to " + formatYear(rangeEnd)}
    >
      <div>
        <b style={{ left: scale.rangeStartPct + "%", right: 100 - scale.rangeEndPct + "%" }} />
        {scale.targetPct !== null && <i style={{ left: scale.targetPct + "%" }} />}
      </div>
      <figcaption className="imprint" translate="no">
        <span>{formatYear(scale.axisStart)}</span>
        <span>{formatYear(scale.axisEnd)}</span>
      </figcaption>
    </figure>
  );
}
