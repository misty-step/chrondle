import {
  MAX_SEATS,
  classifyPresence,
  isHostStale,
  normalizeDisplayName,
  selectMatchParticipants,
  selectNextHost,
} from "../../vendor/parlor/core";
import type { EventCard } from "./events";

export const lifetime = 6 * 60 * 60 * 1000;
type Rules = "race" | "team";
const duration = (room: Room) => (room.rules === "team" ? 60_000 : 45_000);
type Player = {
  playerId: string;
  seatIndex: number;
  name: string;
  joinedAt: number;
  lastSeenAt: number;
  eligibleFromCycle: number;
  score: number;
  usedDouble: boolean;
  pick?: { slot: number; double: boolean };
};
export type Room = {
  code: string;
  created: number;
  host: string;
  players: Player[];
  cycle: number;
  round: number;
  closes: number;
  phase: "lobby" | "picking" | "reveal" | "finished";
  deck: EventCard[];
  rules?: Rules;
};

export class TableError extends Error {}
function requireThat(condition: unknown, message: string): asserts condition {
  if (!condition) throw new TableError(message);
}

export function draw(previous: EventCard[], events: readonly EventCard[]) {
  // One random event per year, then deal distinct years. Never mutate a shared
  // pool or reserve inventory that belongs to a future daily puzzle.
  const skip = new Set(previous.map((card) => card.year));
  // While the illustrated collection is young, keep every fresh year and
  // allow only as many repeats as needed to make a rematch playable.
  const fresh = new Set(events.filter((c) => c.year && !skip.has(c.year)).map((c) => c.year));
  let needed = 7 - fresh.size;
  if (needed > 0) {
    const available = [...skip].filter((y) => events.some((c) => c.year === y));
    while (needed-- > 0 && available.length) {
      skip.delete(available.splice(Math.floor(Math.random() * available.length), 1)[0]);
    }
  }
  const years = new Map<number, EventCard[]>();
  for (const card of events) {
    if (!card.year || skip.has(card.year)) continue;
    const group = years.get(card.year) ?? [];
    group.push(card);
    years.set(card.year, group);
  }
  const pool = [...years.values()]
    .map((group) => group[Math.floor(Math.random() * group.length)])
    .sort((a, b) => a.year - b.year);
  requireThat(pool.length >= 7, "Waiting for more stories. Try again in a moment.");
  // Two well-separated anchors leave room for all three first guesses.
  const take = (lo: number, count: number) =>
    pool.splice(lo + Math.floor(Math.random() * count), 1)[0];
  const third = Math.floor(pool.length / 3);
  return [
    take(0, third),
    take(pool.length - third, third),
    ...Array.from({ length: 5 }, () => take(0, pool.length)),
  ];
}

function timeline(room: Room) {
  return room.deck.slice(0, room.round + 1).sort((a, b) => a.year - b.year);
}
function gap(room: Room) {
  return timeline(room).filter((card) => card.year < room.deck[room.round + 1].year).length;
}
function points(p: Player, correct: number) {
  if (!p.pick) return 0;
  return p.pick.slot === correct ? (p.pick.double ? 2 : 1) : p.pick.double ? -1 : 0;
}

function settle(room: Room) {
  const correct = gap(room);
  for (const p of room.players) p.score += points(p, correct);
  room.phase = room.round === 5 ? "finished" : "reveal";
}
function advance(room: Room, now: number, keepOpeningPicks = false) {
  room.round++;
  room.phase = "picking";
  room.closes = now + duration(room);
  if (!keepOpeningPicks) for (const p of room.players) delete p.pick;
}

export type Command = {
  action: string;
  rules?: Rules;
  token: string;
  name?: string;
  cycle?: number;
  round?: number;
  slot?: number;
  double?: boolean;
};

function guestName(players: Player[]) {
  let number = 1;
  while (players.some((player) => player.name.toLowerCase() === "guest " + number)) number++;
  return "Guest " + number;
}

export function apply(
  stored: Room | undefined,
  code: string,
  input: Command,
  now: number,
  library: readonly EventCard[] = [],
): Room {
  const { action, token } = input;
  requireThat(typeof token === "string" && /^[a-f0-9]{32}$/.test(token), "Invalid seat.");
  const live = stored && now < stored.created + lifetime ? stored : undefined;
  if (action === "create") requireThat(!live, "Code taken.");
  const room: Room | undefined =
    action === "create"
      ? {
          code,
          created: now,
          host: token,
          players: [],
          cycle: 0,
          round: 0,
          closes: 0,
          phase: "lobby",
          deck: [],
        }
      : live;
  requireThat(room, "No table with this code. Check with your host.");
  const waiting = room.phase === "lobby" || room.phase === "finished";
  let me = room.players.find((p) => p.playerId === token);
  if (!me) {
    requireThat(
      action === "create" || action === "join" || action === "invite",
      "Your seat has expired. Join again.",
    );
    requireThat(waiting, "A game is in progress. Join after the last reveal.");
    if (action === "invite") {
      requireThat(
        room.phase === "lobby",
        "This game has ended. Ask the host for a new invitation.",
      );
      // Deal only once, inside the same transaction as the first invited seat.
      // The host still sets the roster, rules and start of the clock.
      if (!room.deck.length) room.deck = draw([], library);
    }
    const name = normalizeDisplayName(action === "invite" ? guestName(room.players) : input.name);
    requireThat(
      name.ok && !/[\p{Cc}\p{Cf}]/u.test(name.value),
      "Choose a name of 1 to 24 characters.",
    );
    if (room.phase === "lobby") room.players = room.players.filter((p) => !isHostStale(p, now));
    requireThat(room.players.length < MAX_SEATS, "This table is full.");
    requireThat(
      !room.players.some((p) => p.name.toLowerCase() === name.value.toLowerCase()),
      "That name is taken.",
    );
    let seatIndex = 0;
    while (room.players.some((p) => p.seatIndex === seatIndex)) seatIndex++;
    me = {
      name: name.value,
      playerId: token,
      seatIndex,
      joinedAt: now,
      lastSeenAt: now,
      eligibleFromCycle: room.cycle + 1,
      score: 0,
      usedDouble: false,
    };
    room.players.push(me);
  }
  me.lastSeenAt = now;
  const host = room.players.find((p) => p.playerId === room.host);
  if (!host || isHostStale(host, now)) {
    const next = selectNextHost({
      members: room.players.filter((p) => classifyPresence(p, now) === "present"),
      now,
    });
    if (next.ok) room.host = next.value.playerId;
  }
  if (room.phase === "picking" && now >= room.closes) settle(room);
  if (["create", "join", "invite", "sync"].includes(action)) return room;
  // A lock may cross the host's start request. It is still the same card.
  const opening = room.phase === "lobby" && room.deck.length === 7;
  requireThat(
    opening && action === "place"
      ? input.cycle === 1 && input.round === 1 && token !== room.host
      : room.cycle === input.cycle && room.round === input.round,
    "The game moved on. Check the latest story.",
  );
  if (action === "start") {
    requireThat(waiting && token === room.host, "Only the host can start a new game.");
    const roster = selectMatchParticipants({
      members: room.players,
      cycle: room.cycle + 1,
      minPlayers: 2,
      now,
    });
    requireThat(roster.ok, "You need two connected players.");
    room.players = roster.value.map((p) => ({
      ...p,
      score: 0,
      usedDouble: opening && !!p.pick?.double,
    }));
    room.rules = input.rules === "team" ? "team" : "race";
    room.cycle++;
    room.round = 0;
    if (!opening) room.deck = draw(room.deck, library);
    advance(room, now, opening);
    if (room.players.every((p) => p.pick)) settle(room);
  } else if (action === "next") {
    requireThat(room.phase === "reveal" && token === room.host, "Wait for the host to advance.");
    advance(room, now);
  } else if (action === "place") {
    requireThat((opening || room.phase === "picking") && !me.pick, "The choice is closed.");
    const slot = input.slot;
    requireThat(
      typeof slot === "number" &&
        Number.isInteger(slot) &&
        slot >= 0 &&
        slot <= (opening ? 2 : room.round + 1),
      "Pick a gap on the timeline.",
    );
    requireThat(
      typeof input.double === "boolean" && !(input.double && me.usedDouble),
      "Your double has already been played.",
    );
    me.pick = { slot, double: input.double };
    if (input.double) me.usedDouble = true;
    if (!opening && room.players.every((p) => p.pick)) settle(room);
  } else throw new TableError("Unknown action.");
  return room;
}

// One private projection per caller. Tokens, the deck, and other open bets never leave the Worker.
export function view(room: Room, token: string, now: number) {
  const me = room.players.find((p) => p.playerId === token);
  requireThat(me, "Your seat has expired. Join again.");
  const reveal = room.phase === "reveal" || room.phase === "finished";
  const opening = room.phase === "lobby" && room.deck.length === 7 && room.host !== token;
  const deal = opening ? { ...room, round: 1 } : room;
  const current = room.phase === "lobby" && !opening ? undefined : deal.deck[deal.round + 1];
  const correct = reveal ? gap(room) : null;
  return {
    code: room.code,
    rules: room.rules ?? "race",
    duration: duration(room),
    cycle: opening ? 1 : room.cycle,
    round: deal.round,
    phase: room.phase,
    remaining: Math.max(0, room.closes - now),
    story: current?.story,
    print: current?.print,
    timeline: (current ? timeline(deal) : []).map(({ year, story, print }) => ({
      year,
      story,
      print,
    })),
    year: reveal ? current!.year : null,
    correct,
    host: room.host === token,
    pick: me.pick,
    usedDouble: me.usedDouble,
    players: room.players.map((p) => ({
      name: p.name,
      seat: p.seatIndex,
      score: p.score,
      present: classifyPresence(p, now) === "present",
      me: p === me,
      host: p.playerId === room.host,
      locked: Boolean(p.pick),
      playing: p.eligibleFromCycle <= room.cycle,
      pick: reveal ? p.pick : undefined,
      delta: correct === null ? 0 : points(p, correct),
    })),
  };
}
export type TableView = ReturnType<typeof view>;
