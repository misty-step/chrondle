"use client";
import { useEffect, useRef, useState, useMemo, type TouchEvent } from "react";
import Link from "next/link";
import {
  BookmarkSimple,
  CaretLeft,
  CaretRight,
  ArrowsOutSimple,
  Shuffle,
  X,
  MagnifyingGlass,
} from "@/components/kit/icons";
import { StoryImage } from "@/components/StoryImage";
import { InlineMarkdown } from "@/components/kit/InlineMarkdown";
import {
  blank,
  century,
  centuryName,
  discoveries,
  distance,
  keyOf,
  type Discovery,
} from "@/lib/atlas";
import { dateOf } from "@/lib/closer";
import { playSound } from "@/lib/sound/soundEngine";
import { Armillary } from "./Armillary";
import { useAtlas } from "./AtlasProvider";
import { Mastery } from "./Mastery";

function Invitation() {
  return (
    <section className="atlas-invite">
      <Armillary />
      <div>
        <div className="imprint">Your collection</div>
        <h2>
          Where will you <em>begin?</em>
        </h2>
        <p>
          Finish Classic or Order to keep the stories you uncover. Come back to turn through the
          years, one print at a time.
        </p>
        <div>
          <Link className="ink-btn" href="/order">
            Play Order
          </Link>
          <Link href="/classic">Play Classic</Link>
        </div>
      </div>
    </section>
  );
}

function Ruler({
  items,
  active,
  pick,
}: {
  items: Discovery[];
  active: Discovery;
  pick: (d: Discovery) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const years = [...new Map(items.map((d) => [d.year, d])).values()];
  useEffect(() => {
    const box = track.current;
    const button = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && button)
      box.scrollTo({
        left: button.offsetLeft - (box.clientWidth - button.offsetWidth) / 2,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
  }, [active.year, items]);
  return (
    <div
      className="date-scale"
      data-many={years.length > 3}
      aria-label="Years discovered"
      ref={track}
    >
      {years.map((item) => (
        <button
          key={item.year}
          type="button"
          aria-current={item.year === active.year ? "date" : undefined}
          onClick={() => pick(items.find((d) => d.year === item.year)!)}
        >
          {dateOf(item.year)}
        </button>
      ))}
    </div>
  );
}

function Picture({ item }: { item: Discovery }) {
  return (
    <div className="atlas-picture">
      <StoryImage year={item.year} story={item.text} className="atlas-print" />
      <span aria-hidden className="type-plate">
        {dateOf(item.year)}
      </span>
    </div>
  );
}

function Leaf({
  items,
  item,
  select,
}: {
  items: Discovery[];
  item: Discovery;
  select: (d: Discovery) => void;
}) {
  const { save } = useAtlas();
  const n = items.indexOf(item);
  const dialog = useRef<HTMLDialogElement>(null);
  const [magnified, zoom] = useState(false);
  const touch = useRef<[number, number] | null>(null);
  const related = [...items.slice(n + 1), ...items.slice(0, n)]
    .filter((d) => distance(item.year, d.year) <= 10)
    .sort((a, b) => distance(item.year, a.year) - distance(item.year, b.year));
  const peer = related[0];
  const step = (by: number) => select(items[(n + by + items.length) % items.length]);
  function swipe(e: TouchEvent) {
    if (!touch.current) return;
    const [x, y] = touch.current;
    touch.current = null;
    const end = e.changedTouches[0],
      dx = end.clientX - x;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(end.clientY - y) * 1.6) step(dx < 0 ? 1 : -1);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        step(e.key === "ArrowRight" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const gestures = {
    onTouchStart: (e: TouchEvent) => {
      touch.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null;
    },
    onTouchEnd: swipe,
  };
  const controls = (
    <div className="leaf-controls">
      <button
        type="button"
        aria-label="Previous story"
        disabled={items.length < 2}
        onClick={() => step(-1)}
      >
        <CaretLeft size={20} />
      </button>
      <span className="imprint">
        {String(n + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
      </span>
      <button
        type="button"
        aria-label="Next story"
        disabled={items.length < 2}
        onClick={() => step(1)}
      >
        <CaretRight size={20} />
      </button>
    </div>
  );
  return (
    <>
      <Ruler items={items} active={item} pick={select} />
      <article className="leaf" {...gestures}>
        <div>
          <button
            type="button"
            className="plate-frame"
            aria-label="Open full page"
            onClick={() => {
              playSound("deal");
              zoom(false);
              dialog.current?.showModal();
            }}
          >
            <Picture item={item} key={item.key} />
            <ArrowsOutSimple size={22} />
          </button>
          <div className="plate-caption">
            <span className="imprint">
              {item.edition.mode} · #{item.edition.number}
            </span>
            {controls}
          </div>
        </div>
        <section>
          <div className="leaf-top">
            <span className="imprint">{centuryName(century(item.year))}</span>
            <button
              type="button"
              aria-label={item.favorite ? "Remove from favorites" : "Add to favorites"}
              aria-pressed={item.favorite}
              onClick={() => {
                playSound(item.favorite ? "toggle" : "chime");
                save({
                  editions: [],
                  marks: { [item.key]: { on: !item.favorite, at: Date.now() } },
                });
              }}
            >
              <BookmarkSimple size={26} weight={item.favorite ? "fill" : "regular"} />
            </button>
          </div>
          <div key={item.key} className="atlas-reading" aria-live="polite" aria-atomic>
            <h2 translate="no">
              {Math.abs(item.year)} <em>{item.year < 0 ? "BC" : "AD"}</em>
            </h2>
            <p>{item.text}</p>
          </div>
          {item.edition.context && (
            <details key={item.key}>
              <summary>About this year</summary>
              <InlineMarkdown>{item.edition.context}</InlineMarkdown>
            </details>
          )}
          {peer && (
            <button type="button" className="meanwhile" onClick={() => select(peer)}>
              <span>✦</span>{" "}
              {peer.year === item.year
                ? "In the same year"
                : distance(peer.year, item.year) +
                  " " +
                  (distance(peer.year, item.year) === 1 ? "year" : "years") +
                  (peer.year < item.year ? " earlier" : " later")}
              <small>{peer.text}</small>
            </button>
          )}
        </section>
      </article>
      <dialog
        ref={dialog}
        className="print-view"
        aria-label="Full page"
        onPointerDown={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div {...(magnified ? {} : gestures)}>
          <header>
            <span className="imprint">{dateOf(item.year)}</span>
            <button
              className="lens"
              type="button"
              aria-pressed={magnified}
              onClick={() => {
                playSound("toggle");
                zoom(!magnified);
              }}
            >
              <MagnifyingGlass size={18} />
              {magnified ? "Fit" : "Zoom"}
            </button>
            <button aria-label="Close full page" onClick={() => dialog.current?.close()}>
              <X size={22} />
            </button>
          </header>
          <div className="loupe" data-closeup={magnified} key={item.key}>
            <Picture item={item} />
          </div>
          <p>{item.text}</p>
          {controls}
        </div>
      </dialog>
    </>
  );
}

function Index({ items, select }: { items: Discovery[]; select: (d: Discovery) => void }) {
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("");
  const [limit, setLimit] = useState(12);
  const periods = [...new Set(items.map((d) => century(d.year)))];
  const filtered = items.filter(
    (d) =>
      (!period || century(d.year) === Number(period)) &&
      (d.text + " " + dateOf(d.year)).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="plate-index">
      <div className="atlas-subhead">
        <h2>Index of stories</h2>
        <div className="index-tools">
          <div className="atlas-query">
            <MagnifyingGlass size={17} />
            <input
              type="search"
              aria-label="Search stories and years"
              placeholder="Find a story or year"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(12);
              }}
            />
          </div>
          {periods.length > 1 && (
            <select
              aria-label="Century"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setLimit(12);
              }}
            >
              <option value="">All centuries</option>
              {periods.map((p) => (
                <option key={p} value={p}>
                  {centuryName(p)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <div className="plates">
        {filtered.slice(0, limit).map((d) => (
          <button key={d.key} type="button" onClick={() => select(d)}>
            <Picture item={d} />
            <div>
              <b className="imprint">
                {dateOf(d.year)} {d.favorite && "✦"}
              </b>
              <span>{d.text}</span>
            </div>
          </button>
        ))}
      </div>
      {!filtered.length && (
        <p>
          No stories match.{" "}
          <button
            onClick={() => {
              setQuery("");
              setPeriod("");
            }}
          >
            Clear filters
          </button>
        </p>
      )}
      {filtered.length > limit && (
        <button className="ink-btn" onClick={() => setLimit(limit + 12)}>
          Show more stories
        </button>
      )}
    </section>
  );
}
export function Atlas() {
  const { ready, book, signed, notice, save } = useAtlas();
  const [page, setPage] = useState("Timeline");
  const [chosen, choose] = useState("");
  const reader = useRef<HTMLDivElement>(null);
  const all = useMemo(() => discoveries(book), [book]);
  const items = useMemo(
    () => (page === "Favorites" ? all.filter((d) => d.favorite) : all),
    [all, page],
  );
  const latest = book.editions.at(-1)?.stories[0];
  const item =
    items.find((d) => d.key === chosen) ??
    items.find((d) => latest && d.key === keyOf(latest)) ??
    items[0];
  useEffect(() => {
    const change = () => choose(location.hash.slice(1));
    change();
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (ready) save(blank(), true);
  }, [ready, save, signed]);
  function pick(d: Discovery) {
    playSound("deal");
    choose(d.key);
    window.history.replaceState(window.history.state, "", "#" + d.key);
  }
  const periods = new Set(all.map((d) => century(d.year))).size;
  return (
    <main className="atlas">
      <header className="atlas-title">
        <h1>
          Atlas <em>of</em> Time
        </h1>
        {all.length > 0 && (
          <p className="imprint">
            {all.length} {all.length === 1 ? "story" : "stories"} · {periods}{" "}
            {periods === 1 ? "century" : "centuries"}
          </p>
        )}
      </header>
      {!ready ? (
        <div className="atlas-wait" role="status">
          Opening your Atlas…
        </div>
      ) : !all.length ? (
        <Invitation />
      ) : (
        <>
          <div className="atlas-tabs">
            {["Timeline", "Favorites", "Mastery"].map((name) => (
              <button
                type="button"
                key={name}
                aria-pressed={page === name}
                onClick={() => {
                  setPage(name);
                  playSound("toggle");
                }}
              >
                {name}
              </button>
            ))}
            {page !== "Mastery" && items.length > 1 && (
              <button
                className="surprise"
                aria-label="Rediscover a story"
                onClick={() =>
                  pick(
                    items[
                      (items.indexOf(item) + 1 + Math.floor(Math.random() * (items.length - 1))) %
                        items.length
                    ],
                  )
                }
              >
                <Shuffle size={19} />
                <span>Rediscover</span>
              </button>
            )}
          </div>
          {page === "Mastery" ? (
            <Mastery
              book={book}
              read={(key) => {
                const found = all.find((d) => d.key === key);
                if (!found) return;
                setPage("Timeline");
                pick(found);
                requestAnimationFrame(() => {
                  reader.current?.focus({ preventScroll: true });
                  reader.current?.scrollIntoView({ block: "start" });
                });
              }}
            />
          ) : item ? (
            <div className="atlas-reader" ref={reader} tabIndex={-1}>
              <Leaf item={item} items={items} select={pick} />
              <Index
                key={page}
                items={items}
                select={(d) => {
                  pick(d);
                  reader.current?.focus({ preventScroll: true });
                  reader.current?.scrollIntoView({ block: "start" });
                }}
              />
            </div>
          ) : (
            <section className="empty-marks">
              <BookmarkSimple size={42} />
              <h2>Your favorite stories</h2>
              <p>Use the bookmark beside a year to keep a story here.</p>
              <button className="ink-btn" onClick={() => setPage("Timeline")}>
                Browse timeline
              </button>
            </section>
          )}
        </>
      )}
      <p className="atlas-foot">
        {notice ||
          (signed
            ? "Your personal collection"
            : "Saved on this device. Sign in to keep your Atlas across devices.")}
      </p>
    </main>
  );
}
