import { describe, expect, it } from "vitest";
import { apply, view, lifetime, type Command, type Room } from "./game";
const events = Array.from({ length: 30 }, (_, i) => ({
  year: i < 5 ? i - 5 : i * 55,
  story: "Library entry " + String(i).padStart(3, "0"),
}));

const host = "a".repeat(32);
const guest = "b".repeat(32);
const code = "TEA2";
function play(room: Room, token: string, action: string, args: Partial<Command> = {}, time = 100) {
  return apply(
    structuredClone(room),
    code,
    { token, action, cycle: room.cycle, round: room.round, ...args },
    time,
    events,
  );
}
function lobby() {
  const room = apply(undefined, code, { action: "create", token: host, name: "Ada" }, 10);
  return play(room, guest, "join", { name: "Bo" });
}

describe("Chrondle Table", () => {
  it.each(["race", "team"] as const)(
    "locks an invitation into the first timed %s story",
    (rules) => {
      const invited = play(lobby(), "c".repeat(32), "invite");
      const token = invited.players[2].playerId;
      const seen = view(invited, token, 100);
      expect(seen).toMatchObject({
        phase: "lobby",
        cycle: 1,
        round: 1,
        year: null,
        correct: null,
        story: invited.deck[2].story,
      });
      expect(seen.timeline).toHaveLength(2);
      expect(view(invited, host, 100).story).toBeUndefined();
      const again = play(invited, token, "invite");
      expect(again.players).toHaveLength(3);
      expect(again.deck).toEqual(invited.deck);
      const lock = { cycle: 1, round: 1, slot: 2, double: true };
      const picked = play(again, token, "place", lock);
      expect(view(picked, host, 100).players[2].pick).toBeUndefined();
      expect(view(play(picked, token, "sync"), token, 100).pick).toEqual({ slot: 2, double: true });
      expect(() => play(picked, token, "place", lock)).toThrow();
      const open = apply(
        structuredClone(picked),
        code,
        { action: "start", token: host, cycle: 0, round: 0, rules },
        110,
        [],
      );
      expect(open.deck).toEqual(invited.deck);
      expect(view(open, token, 110)).toMatchObject({
        story: seen.story,
        usedDouble: true,
        year: null,
        pick: { slot: 2, double: true },
        remaining: rules === "race" ? 45000 : 60000,
      });
      expect(() => play(open, token, "place", lock)).toThrow();
      const one = play(open, host, "place", { slot: 1, double: false }, 120);
      const all = play(one, guest, "place", { slot: 0, double: false }, 130);
      expect(all.phase).toBe("reveal");
      const shown = view(all, token, 130);
      expect(shown.players[2].score).toBe(shown.correct === 2 ? 2 : -1);
      const second = play(all, host, "next", {}, 140);
      expect(second.players[2].pick).toBeUndefined();
      expect(() => play(second, token, "place", { slot: 0, double: true }, 150)).toThrow();
      expect(() => play(second, token, "place", lock, 150)).toThrow();
    },
  );

  it("deals once for multiple invited phones and accepts a lock crossing the start", () => {
    const first = play(lobby(), "c".repeat(32), "invite");
    const second = play(first, "d".repeat(32), "invite");
    expect(second.deck).toEqual(first.deck);
    expect(second.players.map((p) => p.name)).toEqual(["Ada", "Bo", "Guest 1", "Guest 2"]);
    const start = play(second, host, "start");
    const lock = play(start, "c".repeat(32), "place", {
      cycle: 1,
      round: 1,
      slot: 0,
      double: false,
    });
    expect(lock.players[2].pick?.slot).toBe(0);
    expect(() => play(lock, "e".repeat(32), "invite")).toThrow();
  });

  it("keeps tokens, other bets and the unrevealed deck off every phone", () => {
    const open = play(lobby(), host, "start");
    const locked = play(open, guest, "place", { slot: 0, double: true });
    const seen = view(locked, host, 100);
    expect(seen.players[1]).toMatchObject({ locked: true, pick: undefined });
    expect(seen.correct).toBeNull();
    expect(seen.year).toBeNull();
    expect(seen.timeline).toHaveLength(2);
    for (const secret of [host, guest, ...locked.deck.slice(3).map((e) => e.story)])
      expect(JSON.stringify(seen)).not.toContain(secret);
    expect(view(locked, guest, 100).pick).toEqual({ slot: 0, double: true });
    expect(() => play(locked, guest, "place", { slot: 1, double: false })).toThrow();
    expect(() => play(locked, host, "place", { slot: 3, double: false })).toThrow();
    expect(() => play(locked, host, "place", { slot: 1, double: false, round: 0 })).toThrow();
  });
  it("lets the host choose a new pace only between games and keeps old rooms intact", () => {
    const race = play(lobby(), host, "start");
    delete race.rules;
    expect(view(race, host, 100)).toMatchObject({ rules: "race", remaining: 45000 });
    expect(play(race, guest, "sync", { rules: "team" }, 45100).phase).toBe("reveal");
    const team = play(lobby(), host, "start", { rules: "team" });
    expect(play(team, guest, "sync", { rules: "race" }, 45100).phase).toBe("picking");
    const ended = play(team, host, "sync", {}, 60100);
    expect(ended.phase).toBe("reveal");
    expect(view(play(ended, host, "next", {}, 60200), host, 60200).remaining).toBe(60000);
  });
  it("enforces anonymous room boundaries and host authority", () => {
    const room = lobby();
    expect(() => play(room, guest, "start")).toThrow();
    expect(() => play(room, "c".repeat(32), "join", { name: " ADA " })).toThrow();
    expect(() => play(room, host, "sync", {}, 10 + lifetime)).toThrow();
    expect(() => play(room, host, "start", {}, 50000)).toThrow();
    const open = play(room, host, "start");
    expect(() => play(open, "c".repeat(32), "join", { name: "Cy" })).toThrow();
    const timedOut = play(open, guest, "sync", {}, 65000);
    expect(timedOut.host).toBe(guest);
    expect(timedOut.phase).toBe("reveal");
    expect(timedOut.players.map((p) => p.score)).toEqual([0, 0]);
    expect(() => play(timedOut, host, "next", {}, 65001)).toThrow();
    expect(play(timedOut, guest, "next", {}, 65002).round).toBe(2);
  });
  it("settles every pair of first guesses exactly once in either arrival order", () => {
    expect(new Set(events.map((e) => e.year)).size).toBe(events.length);
    const open = play(lobby(), host, "start");
    for (const first of [host, guest])
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++)
          for (const double of [false, true]) {
            const one = play(open, first, "place", {
              slot: first === host ? a : b,
              double: first === host && double,
            });
            const both = play(one, first === host ? guest : host, "place", {
              slot: first === host ? b : a,
              double: first === guest && double,
            });
            const result = view(both, host, 100);
            const correct = open.deck.slice(0, 2).filter((e) => e.year < open.deck[2].year).length;
            expect(result.correct).toBe(correct);
            expect(result.players.map((p) => p.score)).toEqual([
              correct === a ? (double ? 2 : 1) : double ? -1 : 0,
              correct === b ? 1 : 0,
            ]);
            expect(play(both, guest, "sync").players).toEqual(both.players);
          }
  });
  it("scores five stories, forbids a second double and deals fresh cards in the same room", () => {
    let room = play(lobby(), host, "start");
    for (let i = 1; i <= 5; i++) {
      const slot = room.deck.slice(0, i + 1).filter((e) => e.year < room.deck[i + 1].year).length;
      if (i > 1) expect(() => play(room, host, "place", { slot, double: true })).toThrow();
      room = play(room, host, "place", { slot, double: i === 1 });
      room = play(room, guest, "place", { slot, double: false });
      if (i < 5) room = play(room, host, "next");
    }
    expect(room.phase).toBe("finished");
    expect(room.players.map((p) => p.score)).toEqual([6, 5]);
    const again = play(room, host, "start");
    expect(again.players.map((p) => p.score)).toEqual([0, 0]);
    expect(again.deck.every((e) => !room.deck.some((p) => p.year === e.year))).toBe(true);
    expect(again.cycle).toBe(2);
  });
});
