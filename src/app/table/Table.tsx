"use client";

import { formatYearStandard as year } from "@/lib/displayFormatting";
import { ShareSheet } from "@/components/ShareSheet";
import { StoryImage } from "@/components/StoryImage";
import { useState, useEffect, useRef, useCallback, Fragment, type FormEvent } from "react";
import Link from "next/link";
import type { Command, TableView } from "@/table/game";
import { useClientSnapshot } from "@/hooks/useClientSnapshot";
import { Footer } from "@/components/Footer";
import { AppHeader } from "@/components/AppHeader";
import { LoadingShell } from "@/components/LoadingShell";
import { playSound } from "@/lib/sound/soundEngine";

const key = (code: string) => "chrondle.table." + code;
const nickname = "chrondle.nickname";
// A seat belongs to this browser, so opening the invite twice returns to the same guess.
const read = (id: string) => {
  try {
    return localStorage.getItem(id) ?? "";
  } catch {
    return "";
  }
};
const write = (id: string, value: string) => {
  try {
    if (value) localStorage.setItem(id, value);
    else localStorage.removeItem(id);
  } catch {
    /* Private browsing can disable storage. The seat still works on this page. */
  }
};
const invite = (code: string) => "/table?room=" + code;
const invitation = (code: string) => ({
  mode: "Table" as const,
  invite: code,
  summary: "Join my table",
  detail: "Room " + code + "\nYour first story is waiting",
});
function gapLabel(room: TableView, i: number) {
  const before = room.timeline[i - 1]?.year;
  const after = room.timeline[i]?.year;
  if (!before) return "Before " + year(after);
  if (!after) return "After " + year(before);
  return year(before) + " – " + year(after);
}

export function Table({ initialCode, cutOff }: { initialCode: string; cutOff: boolean }) {
  const whole = Boolean(initialCode) && !cutOff;
  const [code, setCode] = useState(initialCode);
  const [joining, setJoining] = useState(cutOff);
  const [arriving, setArriving] = useState(whole);
  const [name, setName] = useState("");
  const [room, setRoom] = useState<TableView>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    cutOff ? "This link lost part of its room code. Enter the four characters to join." : "",
  );
  const [offline, setOffline] = useState(false);

  const activeRequest = useRef(false);
  const request = useRef(0);
  const token = useRef("");
  const send = useCallback(async (target: string, cmd: Omit<Command, "token">, quiet = false) => {
    if (activeRequest.current) return;
    activeRequest.current = !quiet;
    const id = ++request.current;
    if (!quiet) {
      setBusy(true);
      setError("");
    }
    try {
      const res = await fetch("/api/table", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...cmd, token: token.current, code: target }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await res.json();
      if (id !== request.current) return;
      setOffline(false);
      setArriving(false);
      if (!res.ok) {
        if (cmd.action === "join" && res.status === 409) {
          write(key(target), "");
          setRoom(undefined);
        }
        setError(data.error || "The game is unavailable. Try again.");
        return;
      }
      if (cmd.action === "create" || cmd.action === "join") {
        write(key(data.code), token.current);
        write("chrondle.lastTable", data.code);
        if (!quiet) window.history.replaceState(null, "", invite(data.code));
        setCode(data.code);
      }
      if (cmd.action === "name") write(nickname, cmd.name ?? "");
      setRoom(data);
    } catch {
      if (id === request.current) {
        if (quiet) setOffline(true);
        else {
          setArriving(false);
          setError("Couldn’t connect. Check your connection and try again.");
        }
      }
    } finally {
      if (id === request.current) {
        activeRequest.current = false;
        setBusy(false);
      }
    }
  }, []);

  const sit = useCallback(
    (target: string, name: string) => {
      token.current = (target && read(key(target))) || crypto.randomUUID().replaceAll("-", "");
      // Keep the seat before asking for it, so an interrupted visit never plays twice.
      if (target) write(key(target), token.current);
      void send(target, { action: target ? "join" : "create", name });
    },
    [send],
  );

  // The invitation is the first turn: sit down on arrival, with no form in the way.
  useEffect(() => {
    setName(read(nickname));
    if (whole) sit(initialCode, read(nickname));
  }, [initialCode, sit, whole]);

  const activeCode = room?.code;
  useEffect(() => {
    if (!activeCode || busy) return;
    let pending = false;
    const refresh = async () => {
      if (!document.hidden && !pending) {
        pending = true;
        await send(activeCode, { action: "join", name: read(nickname) }, true);
        pending = false;
      }
    };
    const poll = window.setInterval(refresh, 2000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [activeCode, busy, send]);

  function enter(e: FormEvent) {
    e.preventDefault();
    playSound("lock");
    write(nickname, name.trim());
    sit(joining ? code : "", name);
  }
  return (
    <>
      <AppHeader mode="table" />
      <main className="table-page together">
        {error && (
          <p className="table-error" role="alert">
            {error}
          </p>
        )}
        {offline && <p role="status">Reconnecting…</p>}
        {arriving ? (
          <LoadingShell inline intent="table" message="Opening your friend’s table…" />
        ) : !room ? (
          <section className="spread table-start">
            <div className="reading">
              <div className="print vignette" aria-hidden="true" />
              <p className="imprint">2–12 players · Five stories · No account</p>
              <h1 className="question">
                Chrondle <em>Table</em>
              </h1>
              <p className="directions">
                Everyone plays on their own phone. Find a story’s place in time, then see where your
                friends put it.
              </p>
              <p className="directions">
                Race for the most points or pool your guesses to win together. Your first story is
                dealt right away, so you can guess before anyone arrives.
              </p>
            </div>
            <form onSubmit={enter} className="table-enter instrument">
              <div className="switch">
                <button
                  type="button"
                  aria-pressed={!joining}
                  onClick={() => {
                    setJoining(false);
                    setError("");
                    playSound("toggle");
                  }}
                >
                  Host
                </button>
                <button
                  type="button"
                  aria-pressed={joining}
                  onClick={() => {
                    setJoining(true);
                    setError("");
                    playSound("toggle");
                  }}
                >
                  Join
                </button>
              </div>
              <div>
                <label htmlFor="table-name">Your name (optional)</label>
                <input
                  id="table-name"
                  maxLength={24}
                  autoComplete="off"
                  placeholder="A nickname"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              {joining && (
                <div>
                  <label htmlFor="table-code">Room code</label>
                  <input
                    id="table-code"
                    required
                    maxLength={4}
                    minLength={4}
                    autoComplete="off"
                    autoCapitalize="characters"
                    placeholder="ABCD"
                    value={code}
                    onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
                  />
                </div>
              )}
              <button className="ink-btn" disabled={busy}>
                {joining ? "Join table" : "Create table"}
              </button>
              {!initialCode && <ResumeSeat />}
            </form>
          </section>
        ) : (
          <>
            <div className="table-bar">
              <span>
                Table <b>{room.code}</b>
              </span>
              {room.phase === "lobby" || room.phase === "finished" ? (
                <ShareSheet label="Share invite" data={invitation(room.code)} />
              ) : (
                <span>Story {room.round} / 5</span>
              )}
            </div>

            <Round
              // Follow the story, so a gap picked early survives the start of the game.
              key={room.story ?? "lobby"}
              room={room}
              busy={busy}
              act={(options) =>
                void send(room.code, { ...options, cycle: room.cycle, round: room.round })
              }
            />
            <a className="plain-action" href="/table">
              Leave table
            </a>
          </>
        )}
      </main>
      {!room && !arriving && <Footer />}
    </>
  );
}

function Rules() {
  return (
    <p className="directions">
      Place five stories in secret. A hit earns one point. Once per game, double for two points and
      risk losing one if you miss.
    </p>
  );
}

const focus = (field: HTMLInputElement | null) => field?.focus();
function Rename({
  name,
  busy,
  save,
}: {
  name: string;
  busy: boolean;
  save: (name: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null)
    return (
      <button
        type="button"
        className="plain-action rename"
        onClick={() => setDraft(/^Player \d+$/.test(name) ? "" : name)}
      >
        {/^Player \d+$/.test(name) ? "Add your name" : "Change name"}
      </button>
    );
  return (
    <form
      className="rename-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.trim() && draft.trim() !== name) save(draft.trim());
        setDraft(null);
      }}
    >
      <input
        ref={focus}
        aria-label="Your name"
        maxLength={24}
        autoComplete="off"
        placeholder="A nickname"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <button className="press" disabled={busy}>
        Save
      </button>
    </form>
  );
}

function ResumeSeat() {
  const last = useClientSnapshot(
    () => {
      const code = read("chrondle.lastTable");
      return code && read(key(code)) ? code : "";
    },
    () => "",
  );
  return last ? <a href={invite(last)}>Return to table {last}</a> : null;
}

function Clock({ room }: { room: TableView }) {
  const [ms, set] = useState(room.remaining);
  useEffect(() => {
    const deadline = Date.now() + room.remaining;
    const update = () => set(Math.max(0, deadline - Date.now()));
    update();
    const timer = window.setInterval(update, 200);
    return () => clearInterval(timer);
  }, [room.remaining]);
  return (
    <div className="table-clock" data-urgent={ms < 10000}>
      <progress aria-label="Time remaining" max={room.duration || 45000} value={ms} />
      <strong>{Math.ceil(ms / 1000)}s</strong>
    </div>
  );
}

function Round({
  room,
  busy,
  act,
}: {
  room: TableView;
  busy: boolean;
  act: (cmd: Omit<Command, "token">) => void;
}) {
  const [rules, setRules] = useState<"race" | "team">(room.rules ?? "race");
  const [slot, setSlot] = useState<number | null>(null);
  const [double, setDouble] = useState(false);
  const { players, phase, host, timeline } = room;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);
  const lobby = phase === "lobby";
  const picking = phase === "picking";
  const guessing = picking || (lobby && !!room.story);
  const finished = phase === "finished";
  const roster = players.filter((p) => p.playing).sort((a, b) => b.score - a.score);
  const winners = roster.filter((p) => p.score === roster[0].score);
  // A friend who guessed and put the phone away still has a place in the game.
  const ready = players.filter((p) => p.present || (lobby && p.locked)).length;
  const selected = room.pick?.slot ?? slot;
  const team = room.rules === "team";
  const total = roster.reduce((n, p) => n + p.score, 0);
  const goal = room.goal;
  const dealing = (lobby || finished) && !room.between;
  const short = dealing && ready < 2;
  const hostName = players.find((p) => p.host)?.name;
  const mine = players.find((p) => p.me);
  const delta = mine?.delta ?? 0;
  const wasPicking = useRef(picking);
  useEffect(() => {
    if (wasPicking.current && !picking) playSound(delta > 0 ? "chime" : "miss");
    wasPicking.current = picking;
  }, [picking, delta]);

  const next =
    !picking &&
    (host ? (
      short && room.story ? (
        (!lobby || room.pick) && (
          <div className="table-next">
            <ShareSheet label="Invite a friend" primary data={invitation(room.code)} />
          </div>
        )
      ) : lobby && room.story && !room.pick ? null : (
        <button
          className="ink-btn table-next"
          disabled={busy || short}
          onClick={() => {
            playSound("deal");
            act({ action: dealing ? "start" : "next", rules });
          }}
        >
          {!dealing
            ? "Next story"
            : short
              ? "Waiting for a friend"
              : finished
                ? "Play again"
                : "Start game"}
        </button>
      )
    ) : lobby && room.pick ? null : (
      <p className="directions">
        Waiting for {hostName} to{" "}
        {lobby && !room.between ? "start" : finished ? "deal again" : "continue"}.
      </p>
    ));

  return (
    <>
      {lobby && !room.story ? (
        <section className="table-cover">
          <p className="imprint">Share the invite or enter the code at chrondle.app/table</p>
          <h1 className="question">
            Gather <em>round.</em>
          </h1>
          <Rules />
        </section>
      ) : (
        <>
          {team && !lobby && (
            <div className="team-total">
              <span>
                Together · {total} / {goal} pts
              </span>
              <progress max={goal} value={Math.max(0, total)} aria-label="Team progress" />
            </div>
          )}
          {finished && (
            <h1 className="question" role="status">
              {team
                ? total >= goal
                  ? "You won together!"
                  : "Short by " + (goal - total) + (goal - total === 1 ? " point" : " points")
                : winners.map((p) => p.name).join(" & ") +
                  (winners.length > 1 ? " tie!" : " wins!")}
            </h1>
          )}
          {finished && (
            <ShareSheet
              data={{
                mode: "Table",
                summary: team
                  ? total + " of " + goal + " points"
                  : mine?.playing
                    ? "I scored " + mine.score + (mine.score === 1 ? " point" : " points")
                    : "Top score " + roster[0]?.score,
                detail:
                  (team ? "Together" : "Race") + " · " + roster.length + " players · 5 stories",
              }}
            />
          )}
          <div className="table-spread">
            <div>
              {room.story && (
                <StoryImage
                  key={room.story}
                  story={room.story}
                  print={room.print}
                  className="story-engraving"
                />
              )}
              <section className="table-story">
                <div aria-live="polite" className="folio-meta">
                  {lobby
                    ? room.pick
                      ? "Locked · Waiting for the reveal"
                      : "First story · Tap its place in time"
                    : picking
                      ? room.pick
                        ? "Locked · " +
                          players.filter((p) => p.locked).length +
                          " of " +
                          players.length +
                          " ready"
                        : "Choose a gap"
                      : "Revealed · " + year(room.year!)}
                  {picking && <Clock room={room} />}
                </div>
                <h2>{room.story}</h2>
                {lobby && room.pick && (
                  <p role="status" className="directions">
                    <strong>Your guess is in.</strong>{" "}
                    {host && dealing
                      ? short
                        ? "Invite a friend. They get this same story."
                        : "Start the game to reveal the year."
                      : room.between
                        ? "You’ll see the year with everyone else, right after this one."
                        : "You’ll see the year when " + hostName + " starts the game."}
                  </p>
                )}
                {!guessing && (
                  <p className="verdict" role="status">
                    {mine?.playing && (
                      <strong>
                        {!mine.pick
                          ? "Time ran out"
                          : delta > 0
                            ? "Right! +" + delta + (delta === 1 ? " pt" : " pts")
                            : delta < 0
                              ? "Missed double · −1 pt"
                              : "Miss · 0 pts"}
                      </strong>
                    )}
                    <span>
                      {roster.filter((p) => p.delta > 0).length} of {roster.length} got it
                    </span>
                  </p>
                )}
              </section>
            </div>
            <div>
              <div className="timeline">
                {Array.from({ length: timeline.length + 1 }, (_, i) => (
                  <Fragment key={i}>
                    {guessing ? (
                      <button
                        className="gap"
                        disabled={busy || !!room.pick}
                        aria-pressed={selected === i}
                        onClick={() => {
                          playSound("press");
                          setSlot(i);
                        }}
                      >
                        {selected === i ? "✓ " : "＋ "}
                        {gapLabel(room, i)}
                      </button>
                    ) : (
                      room.correct === i && (
                        <p className="inserted">
                          <b>{year(room.year!)}</b>
                          {room.story && <StoryImage story={room.story} print={room.print} />}
                          {room.story}
                        </p>
                      )
                    )}
                    {!guessing && roster.some((p) => p.pick?.slot === i) && (
                      <div className="votes">
                        {roster
                          .filter((p) => p.pick?.slot === i)
                          .map((p) => (
                            <span key={p.seat} data-hit={p.delta > 0}>
                              {p.name}
                              {p.pick?.double ? " ×2" : ""}
                            </span>
                          ))}
                      </div>
                    )}
                    {timeline[i] && (
                      <p>
                        <b>{year(timeline[i].year)}</b>
                        <StoryImage
                          story={timeline[i].story}
                          print={timeline[i].print}
                          year={timeline[i].year}
                        />
                        {timeline[i].story}
                      </p>
                    )}
                  </Fragment>
                ))}
              </div>
              {guessing && !room.pick && (
                <div className="lock-row">
                  {picking && (
                    <div>
                      <input
                        id="table-double"
                        type="checkbox"
                        disabled={room.usedDouble}
                        checked={double}
                        onChange={(e) => {
                          playSound("toggle");
                          setDouble(e.target.checked);
                        }}
                      />
                      <label htmlFor="table-double">
                        {room.usedDouble ? "Double used" : "Double · +2 / −1"}
                      </label>
                    </div>
                  )}
                  <button
                    className="ink-btn"
                    disabled={busy || slot === null}
                    onClick={() => {
                      playSound("lock");
                      act({ action: "place", slot: slot ?? undefined, double });
                    }}
                  >
                    Lock in
                  </button>
                </div>
              )}
              {next}
              {picking && room.pick && (
                <p role="status">
                  Your {room.pick.double ? "double" : "pick"} is in. Waiting for the other players…
                </p>
              )}
            </div>
          </div>
        </>
      )}
      <section className="scorecard">
        <h2>{lobby ? "Players · " + players.length : "Scores"}</h2>
        {[...players]
          .sort((a, b) => b.score - a.score)
          .map((p) => (
            <div key={p.seat}>
              <span>
                {p.name}
                {p.me ? " (you)" : ""}
                <small>
                  {p.host ? "Host" : ""}
                  {!p.present ? " · Away" : ""}
                </small>
                {p.me && !picking && (
                  <Rename
                    name={p.name}
                    busy={busy}
                    save={(name) => act({ action: "name", name })}
                  />
                )}
              </span>
              {lobby ? (
                room.story && <small>{p.locked ? "Guessed" : "Thinking"}</small>
              ) : (
                <>
                  <small>
                    {!p.playing
                      ? finished
                        ? "Next game"
                        : "Next story"
                      : picking
                        ? p.locked
                          ? "Locked"
                          : "Thinking"
                        : p.pick
                          ? gapLabel(room, p.pick.slot) +
                            (p.pick.double ? " ×2" : "") +
                            " · " +
                            (p.delta > 0 ? "+" : "") +
                            p.delta
                          : "Time up"}
                  </small>
                  <b>{p.score}</b>
                </>
              )}
            </div>
          ))}
      </section>
      {lobby && room.story && <Rules />}
      {(lobby || finished) && !room.between && host && (
        <fieldset className="rules">
          <legend className="imprint">Choose the rules</legend>
          <div className="switch">
            <button
              aria-pressed={rules === "race"}
              onClick={() => {
                setRules("race");
                playSound("toggle");
              }}
            >
              Race
            </button>
            <button
              aria-pressed={rules === "team"}
              onClick={() => {
                setRules("team");
                playSound("toggle");
              }}
            >
              Together
            </button>
          </div>
          <p>
            {rules === "team"
              ? "60 seconds per story. Pool your points and reach the shared goal, about three per player, to win."
              : "45 seconds per story. Highest score wins. Ties share the victory."}
          </p>
        </fieldset>
      )}
      {!room.story && next}
      {finished && (
        <div className="continuation">
          <Link href="/classic">Play Classic</Link>
          <Link href="/order">Play Order</Link>
        </div>
      )}
    </>
  );
}
