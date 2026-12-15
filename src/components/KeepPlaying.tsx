"use client";

import Link from "next/link";
import { MODES } from "@/lib/modes";
import type { ModeKey } from "@/lib/modePreference";
import { useTodayModeStatus } from "@/hooks/useTodayModeStatus";

export function KeepPlaying({
  currentMode,
  className = "",
}: {
  currentMode: ModeKey;
  className?: string;
}) {
  const next = currentMode === "order" ? "classic" : "order";
  const status = useTodayModeStatus()[next];
  return (
    <section className={"continuation " + className} aria-label="Play another mode">
      <Link href={MODES[next].route}>
        <span>{MODES[next].label} →</span>
        <small>
          {status === "done" ? "Done today" : status === "todo" ? "Still to finish" : ""}
        </small>
      </Link>
      <Link href="/table">
        <span>Table →</span>
        <small>Play with friends</small>
      </Link>
    </section>
  );
}
