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
import { playSound } from "@/lib/sound/soundEngine";

const key = (code: string) => "chrondle.table." + code;
const invite = (code: string) => "/table?room=" + code;
function gapLabel(room: TableView, i: number) {
  const before = room.timeline[i - 1]?.year;
  const after = room.timeline[i]?.year;
  if (!before) return "Before " + year(after);
  if (!after) return "After " + year(before);
  return year(before) + " – " + year(after);
}

export function Table({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [joining, setJoining] = useState(Boolean(initialCode));
  const [opening, setOpening] = useState(Boolean(initialCode));
  const [name, setName] = useState("");
  const [room, setRoom] = useState<TableView>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);

  const activeRequest = useRef(false);
  const request = useRef(0);
  const token = useRef("");
  const send = useCallback(async (target: string, cmd: Omit<Command, "token">) => {
    const sync = cmd.action === "sync";
    if (activeRequest.current) return;
    activeRequest.current = !sync;
    const id = ++request.current;
    if (!sync) {
      setBusy(true);
      setError("");
    }
    try {
      const res = await fetch("/api/table", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...cmd, token: token.current, code: target }),
        signal: AbortSignal.timeout(8000),
      });
      const data = await res.json();
      if (id !== request.current) return;
      setOffline(false);
      if (!res.ok) {
        if ((sync || cmd.action === "join" || cmd.action === "invite") && res.status === 409) {
          sessionStorage.removeItem(key(target));
          sessionStorage.removeItem(key(target) + ".choice");
          setRoom(undefined);
        }
        setError(data.error || "The game is unavailable. Try again.");
        return;
      }
      if (!sync) {
        sessionStorage.setItem(key(data.code), token.current);
        sessionStorage.setItem("chrondle.lastTable", data.code);
        window.history.replaceState(null, "", invite(data.code));
        setCode(data.code);
      }
      setRoom(data);
    } catch {
      if (id === request.current) {
        if (sync) setOffline(true);
        else setError("Couldn’t connect. Check your connection and try again.");
      }
    } finally {
      if (id === request.current) {
        activeRequest.current = false;
        setBusy(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!initialCode || activeRequest.current) return;
    const saved = sessionStorage.getItem(key(initialCode));
    // Remember the pending seat before the network round trip so even a
    // reload during the join cannot create two players.
    const pending = key(initialCode) + ".pending";
    token.current =
      saved || sessionStorage.getItem(pending) || crypto.randomUUID().replaceAll("-", "");
    if (!saved) sessionStorage.setItem(pending, token.current);
    void send(initialCode, { action: saved ? "sync" : "invite" }).finally(() => {
      if (sessionStorage.getItem(key(initialCode))) sessionStorage.removeItem(pending);
      setOpening(false);
    });
  }, [initialCode, send]);

  const activeCode = room?.code || (offline ? initialCode : undefined);
  useEffect(() => {
    if (!activeCode || busy) return;
    let pending = false;
    const refresh = async () => {
      if (!document.hidden && !pending) {
        pending = true;
        await send(activeCode, { action: "sync" });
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
    const target = joining ? code : "";
    token.current =
      (target && sessionStorage.getItem(key(target))) || crypto.randomUUID().replaceAll("-", "");
    void send(target, { action: target ? "join" : "create", name });
  }
  return (
    <>
      <AppHeader mode="table" />
      <main className="table-page together" data-opening={room?.phase === "lobby" && !!room.story}>
        {room && (
          <div className="table-utility">
            <span className="imprint">Private room</span>
            <Link
              href="/table"
              onNavigate={() => {
                // Hosts create their room on this same page. Ignore any late poll
                // when returning to the entry form and keep the seat for a return.
                request.current++;
                activeRequest.current = false;
                setRoom(undefined);
                setBusy(false);
                setOffline(false);
                setError("");
                setCode("");
                setJoining(false);
              }}
            >
              Leave table
            </Link>
          </div>
        )}
        {error && (
          <p className="table-error" role="alert">
            {error}
          </p>
        )}
        {offline && <p role="status">Reconnecting…</p>}
        {opening && !room ? (
          <p role="status">Opening your table…</p>
        ) : !room ? (
          <section className="spread table-start">
            <div className="reading">
              <div className="print vignette" aria-hidden="true" />
              <p className="imprint">2–12 players · Five stories</p>
              <h1 className="question">
                Chrondle <em>Table</em>
              </h1>
              <p className="directions">
                Everyone plays on their own phone. Find a story’s place in time, then see where your
                friends put it.
              </p>
              <p className="directions">
                Race for the most points or pool your bets to win together. No accounts needed.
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
                <label htmlFor="table-name">Your name</label>
                <input
                  id="table-name"
                  required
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
              {room.phase === "lobby" && !room.story ? (
                <ShareSheet
                  label="Share invite"
                  data={{
                    mode: "Table",
                    invite: room.code,
                    summary: "Join my table",
                    detail: "Room " + room.code,
                  }}
                />
              ) : (
                <span>Story {room.round} / 5</span>
              )}
            </div>

            <Round
              key={room.cycle + "-" + room.round}
              room={room}
              busy={busy}
              act={(options) =>
                void send(room.code, { ...options, cycle: room.cycle, round: room.round })
              }
            />
          </>
        )}
      </main>
      {!room && <Footer />}
    </>
  );
}

function ResumeSeat() {
  const last = useClientSnapshot(
    () => {
      const code = sessionStorage.getItem("chrondle.lastTable");
      return code && sessionStorage.getItem(key(code)) ? code : "";
    },
    () => "",
  );
  return last ? <Link href={invite(last)}>Return to table {last}</Link> : null;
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
  const draftKey = key(room.code) + ".choice";
  const turn = room.cycle + "." + room.round;
  const [draft] = useState(() => sessionStorage.getItem(draftKey)?.split(":"));
  const [slot, setSlot] = useState<number | null>(() => {
    const value = Number(draft?.[1]);
    return draft?.[0] === turn &&
      Number.isInteger(value) &&
      value >= 0 &&
      value <= room.timeline.length
      ? value
      : null;
  });
  const [double, setDouble] = useState(
    !room.usedDouble && draft?.[0] === turn && draft[2] === "true",
  );
  useEffect(() => {
    if (room.pick || !room.story || room.year !== null) sessionStorage.removeItem(draftKey);
    else sessionStorage.setItem(draftKey, [turn, slot ?? "-", double].join(":"));
  }, [draftKey, turn, slot, double, room.pick, room.story, room.year]);
  const { players, phase, host, timeline } = room;
  const previousPhase = useRef(phase);
  useEffect(() => {
    // The clock starting on an invitation is still the same turn.
    if (previousPhase.current !== "lobby" || phase !== "picking") window.scrollTo(0, 0);
    previousPhase.current = phase;
  }, [phase]);
  const lobby = phase === "lobby";
  const invited = lobby && !!room.story;
  const picking = invited || phase === "picking";
  const finished = phase === "finished";
  const roster = players.filter((p) => p.playing).sort((a, b) => b.score - a.score);
  const winners = roster.filter((p) => p.score === roster[0].score);
  const present = players.filter((p) => p.present).length;
  const selected = room.pick?.slot ?? slot;
  const team = room.rules === "team";
  const total = roster.reduce((n, p) => n + p.score, 0);
  const goal = roster.length * 3;
  const mine = players.find((p) => p.me);
  const delta = mine?.delta ?? 0;
  const wasPicking = useRef(picking);
  useEffect(() => {
    if (wasPicking.current && !picking) playSound(delta > 0 ? "chime" : "miss");
    wasPicking.current = picking;
  }, [picking, delta]);

  return (
    <>
      {lobby && !invited ? (
        <section className="table-cover">
          <p className="imprint">Share the invite or enter the code at chrondle.app/table</p>
          <h1 className="question">
            Gather <em>round.</em>
          </h1>
          <p>
            Pick a gap in secret. A hit earns one point. Once per game, double for two points and
            risk losing one if you miss.
          </p>
        </section>
      ) : (
        <>
          {team && (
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
              {picking
                ? room.pick
                  ? "Locked · " +
                    players.filter((p) => p.locked).length +
                    " of " +
                    players.length +
                    " ready"
                  : "Choose a gap"
                : "Revealed · " + year(room.year!)}
              {invited ? <span>{mine?.name} · First turn</span> : picking && <Clock room={room} />}
            </div>
            <h2>{room.story}</h2>
            {!picking && (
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
          <div className="timeline">
            {Array.from({ length: timeline.length + 1 }, (_, i) => (
              <Fragment key={i}>
                {picking ? (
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
                {!picking && roster.some((p) => p.pick?.slot === i) && (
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
          {picking && !room.pick && (
            <div className="lock-row">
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
          {picking && room.pick && (
            <p role="status">
              Your {room.pick.double ? "double" : "pick"} is in.{" "}
              {invited
                ? "It counts when the host starts the game."
                : "Waiting for the other players…"}
            </p>
          )}
        </>
      )}
      <section className="scorecard">
        <h2>{lobby ? "Players · " + present : "Scores"}</h2>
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
              </span>
              {!lobby && (
                <>
                  <small>
                    {!p.playing
                      ? "Next game"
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
      {(lobby || finished) && host && (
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
              ? "60 seconds per story. Pool your points and reach three per player to win."
              : "45 seconds per story. Highest score wins. Ties share the victory."}
          </p>
        </fieldset>
      )}
      {!picking &&
        (host ? (
          <button
            className="ink-btn"
            disabled={busy || ((lobby || finished) && present < 2)}
            onClick={() => {
              playSound("deal");
              act({ action: phase === "reveal" ? "next" : "start", rules });
            }}
          >
            {phase === "reveal"
              ? "Next story"
              : present < 2
                ? "Waiting for a friend"
                : finished
                  ? "Play again"
                  : "Start game"}{" "}
          </button>
        ) : (
          <p>
            Waiting for {players.find((p) => p.host)?.name} to{" "}
            {lobby ? "start" : finished ? "deal again" : "continue"}.
          </p>
        ))}
      {finished && (
        <div className="continuation">
          <Link href="/classic">Play Classic</Link>
          <Link href="/order">Play Order</Link>
        </div>
      )}
    </>
  );
}
