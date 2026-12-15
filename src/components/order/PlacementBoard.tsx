"use client";

import { illustration } from "@/lib/storyArt";
import { Fragment, useState, useRef } from "react";
import { formatYearStandard as year } from "@/lib/displayFormatting";
import { readDraft, saveDraft } from "@/lib/edition";
import { playSound } from "@/lib/sound/soundEngine";
import { award, chronological, isHistory, tally, type Placement } from "@/lib/order/placements";
import type { OrderEvent } from "@/types/orderGameState";

function restore(id: string, count: number) {
  const draft = readDraft(id) as { moves: Placement[]; revealed: boolean } | null;
  if (draft && isHistory(draft.moves, count))
    return {
      moves: draft.moves,
      revealed: draft.moves.length > 0 && (draft.revealed === true || draft.moves.length === count),
    };
  return { moves: [], revealed: false };
}

interface PlacementProps {
  events: OrderEvent[];
  draftId: string;
  finish: (moves: Placement[]) => Promise<boolean>;
  busy: boolean;
  error?: string;
}

export function PlacementBoard({ events, draftId, finish, busy, error }: PlacementProps) {
  const count = events.length - 1;
  const [hand, setHand] = useState(() => restore(draftId, count));
  const { moves, revealed } = hand;
  const { score, max, points } = tally(events, moves);
  const round = moves.length + (revealed ? 0 : 1);
  const card = events[round];
  const timeline = chronological(events.slice(0, round + Number(revealed)));
  const title = useRef<HTMLHeadingElement>(null);
  const final = round === count;
  const won = points[round - 1] > 0;
  function turn(next: typeof hand) {
    saveDraft(draftId, next);
    setHand(next);
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: "nearest" });
  }
  function place(slot: number, timestamp: number) {
    if (revealed || busy) return;
    playSound(award(events, round, slot) ? "chime" : "miss");
    turn({ moves: [...moves, { slot, timestamp }], revealed: true });
  }
  async function advance() {
    if (final) {
      if (await finish(moves)) {
        saveDraft(draftId, null);
        playSound("success");
        window.scrollTo(0, 0);
      }
    } else {
      playSound("whoosh");
      turn({ moves, revealed: false });
    }
  }
  return (
    <div className="play-sheet order">
      <div className="spread">
        <section className="reading">
          <div
            key={card.id}
            className="story-engraving vignette"
            aria-hidden="true"
            style={{ backgroundImage: "url(" + illustration(card.text) + ")" }}
          />
          <div className="book-line imprint">
            <span>
              Story {round} of {count}
            </span>
            <span>
              {score} / {max} pts
            </span>
          </div>
          <h1 tabIndex={-1} ref={title} className="question">
            {revealed ? (
              year(card.year)
            ) : (
              <>
                Where does this <em>fit?</em>
              </>
            )}
          </h1>
          <div aria-live="polite">
            <p key={card.id} className="story-text">
              {card.text}
            </p>
            {revealed ? (
              <div className="verdict">
                <strong>
                  {won
                    ? "Right on time! +" + round + (round === 1 ? " point" : " points")
                    : "Moved to its true place"}
                </strong>
                {!won && (
                  <p>
                    {moves[round - 1].slot < timeline.indexOf(card)
                      ? "It happened later than you thought."
                      : "It happened earlier than you thought."}
                  </p>
                )}
              </div>
            ) : (
              <p className="directions">
                Tap a gap for {round} {round === 1 ? "point" : "points"}. A miss costs nothing.
              </p>
            )}
          </div>
          <div className="steps" aria-label="Points per story">
            {Array.from({ length: count }, (_, i) => (
              <span
                key={i}
                data-state={
                  i < moves.length
                    ? points[i]
                      ? "hit"
                      : "miss"
                    : i === moves.length && !revealed
                      ? "now"
                      : "later"
                }
              >
                {i < moves.length ? (points[i] ? "✓ " + points[i] : "× 0") : "+" + (i + 1)}
              </span>
            ))}
          </div>
          {revealed && (
            <button className="ink-btn advance" disabled={busy} onClick={advance}>
              {busy ? "Saving…" : final ? (error ? "Retry save" : "Finish timeline") : "Next story"}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
        <section aria-label="Timeline" className="timeline">
          <h2 className="imprint">Earliest to latest</h2>
          {Array.from({ length: timeline.length + 1 }, (_, i) => {
            const event = timeline[i];
            return (
              <Fragment key={i}>
                {!revealed && (
                  <button className="gap" disabled={busy} onClick={() => place(i, Date.now())}>
                    <span aria-hidden="true">＋</span>
                    {!i
                      ? "Before " + year(event.year)
                      : !event
                        ? "After " + year(timeline[i - 1].year)
                        : year(timeline[i - 1].year) + " – " + year(event.year)}
                  </button>
                )}
                {event && (
                  <p className={revealed && event === card ? "inserted" : ""}>
                    <b>{year(event.year)}</b>
                    {event.text}
                  </p>
                )}
              </Fragment>
            );
          })}
        </section>
      </div>
    </div>
  );
}
