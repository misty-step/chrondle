"use client";

import { useState, useEffect, useRef, useCallback, Fragment, type FormEvent } from "react";
import Link from "next/link";
import type { Command, TableView } from "@/table/game";
import { Chronometer } from "@/components/Chronometer";

const key = (code: string) => "chrondle.table." + code;
const invite = (code: string) => "/table?room=" + code;
function gapLabel(room: TableView, i: number) {
  const before = room.timeline[i - 1]?.year;
  const after = room.timeline[i]?.year;
  if (!before) return "Before " + after;
  if (!after) return "After " + before;
  return before + " – " + after;
}

export function Table({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState("");
  const [room, setRoom] = useState<TableView>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [link, setLink] = useState("");
  const request = useRef(0);
  const token = useRef("");
  const send = useCallback(async (target: string, cmd: Omit<Command, "token">) => {
    const id = ++request.current;
    const sync = cmd.action === "sync";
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
        if (sync && res.status === 409) {
          sessionStorage.removeItem(key(target));
          setRoom(undefined);
        }
        setError(data.error || "The game is unavailable. Try again.");
        return;
      }
      if (!sync) {
        sessionStorage.setItem(key(data.code), token.current);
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
      if (id === request.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    const saved = initialCode && sessionStorage.getItem(key(initialCode));
    if (saved) {
      token.current = saved;
      void send(initialCode, { action: "sync" });
    }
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
    token.current = crypto.randomUUID().replaceAll("-", "");
    void send(code, { action: code ? "join" : "create", name });
  }
  async function copy() {
    if (!room) return;
    const url = window.location.origin + invite(room.code);
    try {
      await navigator.clipboard.writeText(url);
      setLink("Copied");
    } catch {
      setLink(url);
    }
  }

  return (
    <main className="table-page">
      <header className="folio-rule">
        <Link href="/?all=1">← Chrondle</Link>
        {room ? <a href="/table">Leave table</a> : <span>Powered by Parlor</span>}
      </header>
      {error && (
        <p className="table-error" role="alert">
          {error}
        </p>
      )}
      {offline && <p role="status">Reconnecting…</p>}
      {!room ? (
        <section className="table-start">
          <div className="table-cover">
            <Chronometer />
            <p className="folio-meta">2–12 players · Five stories</p>
            <h1>
              Chrondle <em>Table</em>
            </h1>
            <p>
              Build a timeline with friends. Pick where each story belongs before the year is
              revealed.
            </p>
          </div>
          <form onSubmit={enter} className="table-enter">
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
            <div>
              <label htmlFor="table-code">Room code</label>
              <span id="host-hint">Leave blank to host</span>
              <input
                id="table-code"
                aria-describedby="host-hint"
                maxLength={4}
                minLength={4}
                autoComplete="off"
                autoCapitalize="characters"
                placeholder="ABCD"
                value={code}
                onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
              />
            </div>
            <button className="ink-btn" disabled={busy}>
              {code ? "Join table" : "Create table"} →
            </button>
          </form>
        </section>
      ) : (
        <>
          <div className="table-bar">
            <span>
              Table <b>{room.code}</b>
            </span>
            {room.phase === "lobby" ? (
              <button className="press" onClick={copy}>
                {link === "Copied" ? "Link copied" : "Copy invite"}
              </button>
            ) : (
              <span>Story {room.round} / 5</span>
            )}
          </div>
          {room.phase === "lobby" && link.startsWith("http") && <p>{link}</p>}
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
  const [slot, setSlot] = useState<number | null>(null);
  const [double, setDouble] = useState(false);
  const { players, phase, host, timeline } = room;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);
  const lobby = phase === "lobby";
  const picking = phase === "picking";
  const finished = phase === "finished";
  const roster = players.filter((p) => p.playing).sort((a, b) => b.score - a.score);
  const winners = roster.filter((p) => p.score === roster[0].score);
  const present = players.filter((p) => p.present).length;
  const selected = room.pick?.slot ?? slot;

  return (
    <>
      {lobby ? (
        <section className="table-cover">
          <p className="folio-meta">Join at chrondle.app/table</p>
          <h1>
            Gather <em>round.</em>
          </h1>
          <p>
            Each story gives you 45 seconds. Everyone picks a gap in secret. Score one per hit. Once
            a game, play your double for two points or lose one if you miss.
          </p>
        </section>
      ) : (
        <>
          {finished && (
            <h1 className="result" role="status">
              {winners.map((p) => p.name).join(" & ")}{" "}
              <em>{winners.length > 1 ? "tie" : "wins"}!</em>
            </h1>
          )}
          <section className="table-story">
            <p aria-live="polite" className="folio-meta">
              {picking
                ? room.pick
                  ? "Locked · " +
                    players.filter((p) => p.locked).length +
                    " of " +
                    players.length +
                    " ready"
                  : "Choose a gap"
                : "Revealed · " + room.year}
              {picking && <strong>{Math.ceil(room.remaining / 1000)}s</strong>}
            </p>
            <h2>{room.story}</h2>
          </section>
          <div className="chronicle">
            {Array.from({ length: timeline.length + 1 }, (_, i) => (
              <Fragment key={i}>
                {picking ? (
                  <button
                    className="gap"
                    disabled={busy || !!room.pick}
                    aria-pressed={selected === i}
                    onClick={() => setSlot(i)}
                  >
                    {selected === i ? "✓ " : "＋ "}
                    {gapLabel(room, i)}
                  </button>
                ) : (
                  room.correct === i && (
                    <p className="inserted">
                      <b>{room.year}</b>
                      {room.story}
                    </p>
                  )
                )}
                {timeline[i] && (
                  <p>
                    <b>{timeline[i].year}</b>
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
                  onChange={(e) => setDouble(e.target.checked)}
                />
                <label htmlFor="table-double">
                  {room.usedDouble ? "Double used" : "Double · +2 / −1"}
                </label>
              </div>
              <button
                className="ink-btn"
                disabled={busy || slot === null}
                onClick={() => act({ action: "place", slot: slot ?? undefined, double })}
              >
                Lock in
              </button>
            </div>
          )}
          {picking && room.pick && (
            <p role="status">
              Your {room.pick.double ? "double" : "pick"} is in. Waiting for the other players…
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
      {!picking &&
        (host ? (
          <button
            className="ink-btn"
            disabled={busy || ((lobby || finished) && present < 2)}
            onClick={() => act({ action: phase === "reveal" ? "next" : "start" })}
          >
            {phase === "reveal"
              ? "Next story"
              : present < 2
                ? "Waiting for a friend"
                : finished
                  ? "Play again"
                  : "Start game"}{" "}
            →
          </button>
        ) : (
          <p>
            Waiting for {players.find((p) => p.host)?.name} to{" "}
            {lobby ? "start" : finished ? "deal again" : "continue"}.
          </p>
        ))}
    </>
  );
}
