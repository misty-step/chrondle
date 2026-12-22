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
  pick?: Pick;
  /** A guess on the story this player will meet next, made while others wait. */
  early?: Pick;
  /** First story of the game this player counts in. Unset means the first. */
  from?: number;
};
type Pick = { slot: number; double: boolean };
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
  /** The next game's hand, dealt early so an invited friend can already guess. */
  next?: EventCard[];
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

const isWaiting = (room: Room) => room.phase === "lobby" || room.phase === "finished";
const inGame = (room: Room, p: Player) =>
  p.eligibleFromCycle <= room.cycle && (p.from ?? 1) <= room.round;

/**
 * The hand and round in front of one player. Someone between games, or who
 * arrived during a reveal, is already looking at the story everyone meets next.
 */
function table(room: Room, p: Player) {
  if (inGame(room, p)) return { deck: room.deck, round: room.round, ahead: false };
  return isWaiting(room)
    ? { deck: room.next ?? [], round: 1, ahead: true }
    : { deck: room.deck, round: room.round + 1, ahead: true };
}
/** Whether this caller is between games with no story to guess yet. */
export function needsHand(room: Room, token: string) {
  const p = room.players.find((p) => p.playerId === token);
  return isWaiting(room) && !room.next && !(p && inGame(room, p));
}
function timeline({ deck, round }: { deck: EventCard[]; round: number }) {
  return deck.slice(0, round + 1).sort((a, b) => a.year - b.year);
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
function advance(room: Room, now: number) {
  room.round++;
  room.phase = "picking";
  room.closes = now + duration(room);
  for (const p of room.players) {
    p.pick = p.early;
    delete p.early;
    if (p.pick?.double) p.usedDouble = true;
  }
  if (room.players.every((p) => p.pick)) settle(room);
}

const taken = (room: Room, name: string, self?: Player) =>
  room.players.some((p) => p !== self && p.name.toLowerCase() === name.toLowerCase());
function readName(input: unknown) {
  const name = normalizeDisplayName(input);
  requireThat(
    name.ok && !/[\p{Cc}\p{Cf}]/u.test(name.value),
    "Choose a name of 1 to 24 characters.",
  );
  return name.value;
}
// An invitation never waits on a form: a friend can play first and sign later.
function seatName(room: Room, input: unknown, seatIndex: number) {
  const name = input ? readName(input) : "";
  if (name && !taken(room, name)) return name;
  let n = seatIndex + 1;
  while (taken(room, "Player " + n)) n++;
  return "Player " + n;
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
  requireThat(room, "No open table with this code. Tables close after six hours.");
  // Close an expired story first, so nobody sits down to one that is already over.
  if (room.phase === "picking" && now >= room.closes) settle(room);
  const waiting = isWaiting(room);
  let me = room.players.find((p) => p.playerId === token);
  if (!me) {
    requireThat(action === "create" || action === "join", "Your seat has expired. Join again.");
    if (room.phase === "lobby")
      room.players = room.players.filter((p) => p.early || !isHostStale(p, now));
    requireThat(room.players.length < MAX_SEATS, "This table is full.");
    let seatIndex = 0;
    while (room.players.some((p) => p.seatIndex === seatIndex)) seatIndex++;
    me = {
      name: seatName(room, input.name, seatIndex),
      playerId: token,
      seatIndex,
      joinedAt: now,
      lastSeenAt: now,
      eligibleFromCycle: waiting ? room.cycle + 1 : room.cycle,
      from: waiting ? 1 : room.phase === "reveal" ? room.round + 1 : room.round,
      score: 0,
      usedDouble: false,
    };
    room.players.push(me);
  }
  if (needsHand(room, token) && library.length) room.next = draw(room.deck, library);
  me.lastSeenAt = now;
  const host = room.players.find((p) => p.playerId === room.host);
  if (!host || isHostStale(host, now)) {
    const next = selectNextHost({
      members: room.players.filter((p) => classifyPresence(p, now) === "present"),
      now,
    });
    if (next.ok) room.host = next.value.playerId;
  }
  if (action === "name") {
    const name = readName(input.name);
    requireThat(!taken(room, name, me), "That name is taken.");
    me.name = name;
  }
  if (["create", "join", "sync", "name"].includes(action)) return room;
  requireThat(
    room.cycle === input.cycle && room.round === input.round,
    "The game moved on. Check the latest story.",
  );
  if (action === "start") {
    requireThat(waiting && token === room.host, "Only the host can start a new game.");
    // A friend who has already guessed keeps the seat after putting the phone down.
    const roster = selectMatchParticipants({
      members: room.players.map((p) => (p.early ? { ...p, lastSeenAt: now } : p)),
      cycle: room.cycle + 1,
      minPlayers: 2,
      now,
    });
    requireThat(roster.ok, "You need two connected players.");
    const seated = new Set(roster.value.map((p) => p.playerId));
    room.players = room.players
      .filter((p) => seated.has(p.playerId))
      .map((p) => ({ ...p, score: 0, usedDouble: false, from: 1 }));
    room.rules = input.rules === "team" ? "team" : "race";
    room.cycle++;
    room.round = 0;
    room.deck = room.next ?? draw(room.deck, library);
    delete room.next;
    advance(room, now);
  } else if (action === "next") {
    requireThat(room.phase === "reveal" && token === room.host, "Wait for the host to advance.");
    advance(room, now);
  } else if (action === "place") {
    const { deck, round, ahead } = table(room, me);
    requireThat(
      ahead ? deck.length && !me.early : room.phase === "picking" && !me.pick,
      "The choice is closed.",
    );
    const slot = input.slot;
    requireThat(
      typeof slot === "number" && Number.isInteger(slot) && slot >= 0 && slot <= round + 1,
      "Pick a gap on the timeline.",
    );
    requireThat(
      typeof input.double === "boolean" && !(input.double && me.usedDouble),
      "Your double has already been played.",
    );
    if (ahead) {
      me.early = { slot, double: input.double };
      return room;
    }
    me.pick = { slot, double: input.double };
    if (input.double) me.usedDouble = true;
    if (room.players.every((p) => p.pick)) settle(room);
  } else throw new TableError("Unknown action.");
  return room;
}

// One private projection per caller. Tokens, the deck, and other open bets never leave the Worker.
export function view(room: Room, token: string, now: number) {
  const me = room.players.find((p) => p.playerId === token);
  requireThat(me, "Your seat has expired. Join again.");
  const { deck, round, ahead } = table(room, me);
  const reveal = !ahead && (room.phase === "reveal" || room.phase === "finished");
  const current = deck[round + 1];
  const correct = reveal ? gap(room) : null;
  const roster = room.players.filter((p) => inGame(room, p));
  return {
    code: room.code,
    rules: room.rules ?? "race",
    duration: duration(room),
    cycle: room.cycle,
    round: room.round,
    // Waiting for the others, with or without a story already on the table.
    phase: ahead ? ("lobby" as const) : room.phase,
    between: ahead && room.phase === "reveal",
    remaining: Math.max(0, room.closes - now),
    story: current?.story,
    print: current?.print,
    timeline: timeline({ deck, round }).map(({ year, story, print }) => ({ year, story, print })),
    year: reveal ? current.year : null,
    correct,
    host: room.host === token,
    pick: ahead ? me.early : me.pick,
    usedDouble: me.usedDouble,
    // Three points each, or every story left for someone who arrived late.
    goal: roster.reduce((n, p) => n + Math.min(3, 6 - (p.from ?? 1)), 0),
    players: room.players.map((p) => ({
      name: p.name,
      seat: p.seatIndex,
      score: p.score,
      present: classifyPresence(p, now) === "present",
      me: p === me,
      host: p.playerId === room.host,
      locked: Boolean(ahead ? p.early : p.pick),
      playing: inGame(room, p),
      pick: reveal ? p.pick : undefined,
      delta: correct === null ? 0 : points(p, correct),
    })),
  };
}
export type TableView = ReturnType<typeof view>;
