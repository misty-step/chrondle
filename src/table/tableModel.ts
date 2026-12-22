import assert from "node:assert/strict";
import { checkProperty, gen } from "@anomaly/tear/pbt";
import { apply, view, TableError, type Command, type Room } from "./game";

const library = Array.from({ length: 30 }, (_, i) => ({
  year: i < 5 ? i - 5 : i * 55,
  story: "Library entry " + String(i).padStart(3, "0"),
}));
const token = (seat: number) => String(seat).repeat(32);

const history = gen.array(
  gen.record({
    seat: gen.int({ min: 0, max: 3 }),
    // Listed more than once to weight play over arrivals.
    action: gen.constantFrom("join", "place", "place", "place", "start", "next", "next", "reload"),
    slot: gen.int({ min: 0, max: 6 }),
    double: gen.bool(),
    wait: gen.constantFrom(0, 500, 2_000, 20_000, 46_000, 61_000),
  }),
  { minLength: 1, maxLength: 60 },
);

type Step = typeof apply;

/**
 * Random friends arrive, guess, reload, wander off and host a private table.
 * A guess is one turn: never lost, never replayed, never an answer early.
 */
export function runTableModel(step: Step = apply, replay?: string) {
  return checkProperty(
    { name: "chrondle-table-turn-one", seed: 20261222, maxRuns: 400, replay },
    history,
    async (actions) => {
      let now = 1_000;
      let room: Room = step(undefined, "TEA2", { action: "create", token: token(0) }, now, library);
      // What each friend has locked, by story. The room must agree until it is scored.
      const locked = new Map<string, { story: string; slot: number }>();

      for (const { seat, action, slot, double, wait } of actions) {
        now += wait;
        const input: Command = {
          action: action === "reload" ? "join" : action,
          token: token(seat),
          cycle: room.cycle,
          round: room.round,
          slot,
          double,
        };
        const before = room.players.find((p) => p.playerId === token(seat));
        const seen = before && view(room, token(seat), now);
        try {
          room = step(structuredClone(room), "TEA2", input, now, library);
        } catch (error) {
          assert(error instanceof TableError, String(error));
          continue;
        }

        const mine = view(room, token(seat), now);
        if (action === "place" && mine.pick && !seen?.pick)
          locked.set(token(seat), { story: mine.story!, slot });

        for (const p of room.players) {
          const seenNow = view(room, p.playerId, now);
          const told = JSON.stringify({ ...seenNow, timeline: [], year: null });
          // An arrival always has a story to guess or one being revealed.
          assert(seenNow.story, "nobody sits at an empty table");
          // The answer stays off every phone until that friend's story is revealed.
          if (seenNow.phase === "lobby" || seenNow.phase === "picking") {
            assert.equal(seenNow.year, null);
            assert.equal(seenNow.correct, null);
            assert(seenNow.players.every((q) => q.pick === undefined));
            const answer = library.find((e) => e.story === seenNow.story)!.year;
            assert(seenNow.timeline.every((e) => e.year !== answer));
          }
          assert(!room.players.some((q) => told.includes(q.playerId)), "seat keys stay private");
          assert(Math.abs(p.score) <= 6);
          // A locked guess survives reloads, waiting and the start of the game.
          const kept = locked.get(p.playerId);
          if (kept && seenNow.story === kept.story) assert.equal(seenNow.pick?.slot, kept.slot);
        }
        // Someone who guessed before the game is never dropped from it.
        if (action === "start")
          for (const [id, guess] of locked)
            if (guess.story === room.deck[2].story)
              assert(room.players.some((p) => p.playerId === id && p.pick));
      }
    },
  );
}
