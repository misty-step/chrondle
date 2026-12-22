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
    const twin = play(room, "c".repeat(32), "join", { name: " ADA " });
    expect(twin.players[2].name).toBe("Player 3");
    expect(() => play(twin, "c".repeat(32), "name", { name: "ada" })).toThrow("taken");
    expect(play(twin, "c".repeat(32), "name", { name: "Cy" }).players[2].name).toBe("Cy");
    expect(() => play(room, host, "sync", {}, 10 + lifetime)).toThrow();
    expect(() => play(room, host, "start", {}, 50000)).toThrow();
    const open = play(room, host, "start");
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
  it("gives an invited friend the first story at once and keeps that guess for the game", () => {
    const room = lobby();
    const seen = view(room, guest, 100);
    expect(seen).toMatchObject({ phase: "lobby", year: null, correct: null });
    expect(seen.story).toBe(view(room, host, 100).story);
    const early = play(room, guest, "place", { slot: 1, double: false });
    expect(() => play(early, guest, "place", { slot: 0, double: false })).toThrow("closed");
    // The friend's phone is asleep when the host starts a few minutes later.
    const later = play(early, host, "sync", {}, 300_000);
    const open = play(later, host, "start", {}, 300_000);
    expect(view(open, guest, 300_000)).toMatchObject({
      phase: "picking",
      story: seen.story,
      pick: { slot: 1 },
    });
    const both = play(open, host, "place", { slot: 1, double: false }, 300_000);
    expect(both.phase).toBe("reveal");
    expect(new Set(both.players.map((p) => p.score)).size).toBe(1);
  });
  it("reveals at once when everyone guessed before the start", () => {
    let room = play(lobby(), guest, "place", { slot: 0, double: false });
    room = play(room, host, "place", { slot: 2, double: false });
    expect(play(room, host, "start").phase).toBe("reveal");
  });
  it("seats a late friend at a live story, and after a reveal at the next one", () => {
    const late = "c".repeat(32);
    const open = play(lobby(), host, "start");
    const live = play(open, late, "join");
    expect(view(live, late, 100)).toMatchObject({ phase: "picking", story: open.deck[2].story });
    const shown = play(open, host, "sync", {}, 45_100);
    const between = play(shown, late, "join", {}, 45_200);
    const seen = view(between, late, 45_200);
    expect(seen).toMatchObject({ phase: "lobby", between: true, year: null });
    expect(seen.story).toBe(open.deck[3].story);
    const early = play(between, late, "place", { slot: 3, double: false }, 45_300);
    const next = play(early, host, "next", {}, 45_400);
    expect(view(next, late, 45_400)).toMatchObject({ round: 2, pick: { slot: 3 }, goal: 9 });
  });
  it("keeps finished scores up for the players while a new friend starts the next game", () => {
    let room = play(lobby(), host, "start");
    for (let i = 1; i <= 5; i++) {
      room = play(room, host, "place", { slot: 0, double: false });
      room = play(room, guest, "place", { slot: 0, double: false });
      if (i < 5) room = play(room, host, "next");
    }
    const late = "c".repeat(32);
    const joined = play(room, late, "join");
    expect(view(joined, host, 100)).toMatchObject({ phase: "finished" });
    expect(view(joined, late, 100).phase).toBe("lobby");
    const early = play(joined, late, "place", { slot: 0, double: false });
    const again = play(early, host, "start");
    expect(view(again, late, 100)).toMatchObject({ round: 1, pick: { slot: 0 } });
    expect(again.players.find((p) => p.playerId === host)?.pick).toBeUndefined();
  });
});
