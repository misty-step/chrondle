"use client";

import Link from "next/link";
import { Archive } from "@/components/kit/icons";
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
  mode?: "classic" | "order" | "table";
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
      <a className="maker imprint" href="https://mistystep.io">
        <svg width="31" height="24" viewBox="0 0 31 24" fill="currentColor" aria-hidden="true">
          <path d="M0 21 12 3l3 5-9 13zm9 0L21 2l10 19h-6l-5-10-6 10z" />
          <circle cx="5" cy="5" r="3" fill="var(--mb-accent)" />
        </svg>
        Misty Step
      </a>
      <Controls />
    </header>
  );
}

export function AppHeader({
  currentStreak,
  isDebugMode,
  puzzleNumber,
  isArchive,
  mode = "classic",
}: AppHeaderProps) {
  return (
    <header className="mastbar play-bar">
      <Link className="wordmark" href="/?all=1">
        Chrondle<span>.</span>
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
          className="archive-link"
        >
          <Archive className="size-4" aria-hidden="true" />
          <span>Archive</span>
        </NavbarButton>
      </nav>
      <Controls table={mode === "table"} />
      {(puzzleNumber || isArchive) && (
        <div className="issue imprint" data-archive={!!isArchive}>
          <span>
            <span>
              {isArchive ? "Archive · " : ""}
              {mode}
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
