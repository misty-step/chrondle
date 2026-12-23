/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cardContent } from "@/lib/scorecard";
import { ClassicEntry, OrderEntry } from "../ArchiveEntry";

const replace = vi.hoisted(() => vi.fn());
const today = { puzzle: { puzzleNumber: 497 }, isLoading: false };
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/hooks/useTodaysPuzzle", () => ({ useTodaysPuzzle: () => today }));
vi.mock("@/hooks/useTodaysOrderPuzzle", () => ({ useTodaysOrderPuzzle: () => today }));
vi.mock("@/components/classic/ClassicArchivePuzzleClient", () => ({
  ClassicArchivePuzzleClient: (p: { puzzleNumber: number }) => <p>board {p.puzzleNumber}</p>,
}));
vi.mock("@/components/order/ArchiveOrderPuzzleClient", () => ({
  ArchiveOrderPuzzleClient: (p: { puzzleNumber: number }) => <p>board {p.puzzleNumber}</p>,
}));

describe.each([
  ["Classic", ClassicEntry, "/archive/puzzle/"],
  ["Order", OrderEntry, "/archive/order/"],
] as const)("opening a shared %s link", (mode, Entry, path) => {
  beforeEach(() => {
    vi.useFakeTimers();
    replace.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("sends every result to its own number", () => {
    const { url } = cardContent({ mode, number: 498, summary: "", detail: "" });
    expect(new URL(url).pathname).toBe(path + "498");
  });
  it("opens a past puzzle", () => {
    render(<Entry puzzleNumber={496} />);
    expect(screen.getByText("board 496")).toBeTruthy();
  });
  it("hands today's puzzle to the daily page", () => {
    render(<Entry puzzleNumber={497} />);
    expect(replace).toHaveBeenCalledExactlyOnceWith("/" + mode.toLowerCase());
  });
  it("opens a friend's puzzle whose day has begun elsewhere, and nothing later", () => {
    vi.setSystemTime(new Date(2026, 11, 22, 23, 30)); // late evening here, tomorrow at UTC+14
    render(<Entry puzzleNumber={498} />);
    expect(screen.getByText("board 498")).toBeTruthy();
    render(<Entry puzzleNumber={499} />);
    expect(screen.getByRole("heading", { name: "Outside the archive" })).toBeTruthy();
  });
});
