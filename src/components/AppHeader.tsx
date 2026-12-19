"use client";

import Link from "next/link";
import { Wordmark } from "./Wordmark";
import { AuthButtons } from "@/components/AuthButtons";
import { AdminButton } from "@/components/AdminButton";
import { ThemeToggle } from "@/components/kit/ThemeToggle";
import { SoundToggle } from "@/components/kit/SoundToggle";
import { NavbarButton } from "@/components/kit/NavbarButton";
import { playSound } from "@/lib/sound/soundEngine";

interface AppHeaderProps {
  currentStreak?: number;
  isDebugMode?: boolean;
  puzzleNumber?: number;
  puzzleDate?: string;
  isArchive?: boolean;
  mode?: "classic" | "order" | "table" | "atlas";
}

function Controls({ table = false }: { table?: boolean }) {
  return (
    <div className="tools">
      <SoundToggle />
      <ThemeToggle />
      {!table && (
        <>
          <AdminButton />
          <AuthButtons />
        </>
      )}
    </div>
  );
}

export function CoverBar() {
  return (
    <header className="mastbar">
      <span className="edition-name imprint">The daily edition</span>
      <Controls />
    </header>
  );
}

export function AppHeader({
  currentStreak,
  isDebugMode,
  puzzleNumber,
  isArchive,
  mode,
}: AppHeaderProps) {
  return (
    <header className="mastbar play-bar">
      <Link className="wordmark" href="/?all=1" aria-label="Chrondle">
        <Wordmark />
        {isDebugMode && <small> Debug</small>}
      </Link>
      <nav aria-label="Game navigation">
        {(["classic", "order", "table"] as const).map((key) => (
          <Link
            key={key}
            href={"/" + key}
            aria-current={mode === key && !isArchive ? "page" : undefined}
            onClick={(e) => {
              if (key === "table" && mode === "table") e.preventDefault();
              else playSound("whoosh");
            }}
          >
            {key}
          </Link>
        ))}
        <NavbarButton
          href={mode === "order" ? "/archive/order" : "/archive"}
          title="Browse puzzle archive"
          aria-label="Browse puzzle archive"
          aria-current={isArchive ? "page" : undefined}
          onClick={() => playSound("whoosh")}
          className="archive-link"
        >
          <span>Archive</span>
        </NavbarButton>
        {mode !== "table" && (
          <Link
            href="/atlas"
            aria-current={mode === "atlas" ? "page" : undefined}
            onClick={() => playSound("deal")}
          >
            Atlas
          </Link>
        )}
      </nav>
      <Controls table={mode === "table"} />
      {(puzzleNumber || isArchive) && (
        <div className="issue imprint" data-archive={!!isArchive}>
          <span>
            <span>
              {isArchive ? "Archive · " : ""}
              {mode ?? "classic"}
            </span>{" "}
            {puzzleNumber ? "#" + puzzleNumber : ""}
          </span>
          {currentStreak ? (
            <span aria-label={"Current streak: " + currentStreak + " day streak"}>
              {currentStreak} day streak
            </span>
          ) : null}
        </div>
      )}
    </header>
  );
}
