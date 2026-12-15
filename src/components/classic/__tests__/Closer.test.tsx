import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, screen, render, fireEvent, waitFor } from "@testing-library/react";
import { Closer } from "../Closer";
import { loadTrail } from "@/lib/closer";
vi.mock("@/lib/sound/soundEngine", () => ({ playSound: vi.fn() }));
const key = "test-game";
const clues = ["Ships sail across the ocean", "The emperor abdicates."];
const year = () => screen.getByLabelText("Year");
const guess = (text: string) => {
  fireEvent.change(year(), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Guess" }));
};
afterEach(() => {
  cleanup();
  localStorage.removeItem(key + ".closer");
});
describe("Closer", () => {
  it("keeps earlier and later straight across 1 BC and AD, skips repeats and never submits a miss", async () => {
    const solve = vi.fn().mockResolvedValue(true);
    render(<Closer answer={-1} events={clues} draftId={key} onSolve={solve} complete />);
    guess("0");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter 1");
    guess("1");
    expect(screen.getByRole("status")).toHaveTextContent("Earlier than 1 AD");
    guess("1");
    expect(screen.getByRole("alert")).toHaveTextContent("Already tried");
    fireEvent.click(screen.getByRole("radio", { name: "BC" }));
    guess("2");
    expect(screen.getByRole("status")).toHaveTextContent("Later than 2 BC");
    expect(solve).not.toHaveBeenCalled();
    guess("1");
    expect(await screen.findByText("Exactly right")).toBeInTheDocument();
    expect(solve).toHaveBeenCalledWith(3);
    expect(screen.getByTestId("results-focus-anchor")).toHaveFocus();
    fireEvent.click(screen.getByText("Read all clues"));
    expect(screen.getByText(clues[1])).toBeVisible();
    expect(loadTrail(key + ".closer", 2, -1).clue).toBe(0);
    expect(screen.getByText("3 guesses")).toBeVisible();
    expect(loadTrail(key + ".closer", 2, -1).solved).toEqual(-1);
  });
  it("recovers a failed exact save and blocks rapid repeated submits", async () => {
    let finish: (ok: boolean) => void = () => {};
    const solve = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
      )
      .mockResolvedValue(true);
    render(<Closer answer={1903} events={clues} draftId={key} onSolve={solve} complete />);
    guess("1904");
    guess("1903");
    fireEvent.submit(year().closest("form")!);
    expect(solve).toHaveBeenCalledTimes(1);
    finish(false);
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
    expect(year()).toHaveValue("1903");
    expect(loadTrail(key + ".closer", 2, 1903).solved).toBeUndefined();
    guess("1903");
    await waitFor(() => expect(screen.getByText("2 guesses")).toBeVisible());
  });
  it("keeps earlier clues open and restores the high-water mark of old paged drafts", () => {
    localStorage.setItem(
      key + ".closer",
      JSON.stringify({
        version: 1,
        clue: 0,
        misses: [
          { year: 42, clue: 1 },
          { year: 43, clue: 0 },
        ],
      }),
    );
    render(<Closer answer={1903} events={clues} draftId={key} />);
    expect(screen.getByText(clues[0])).toBeVisible();
    expect(screen.getByText(clues[1])).toBeVisible();
    expect(screen.getAllByText("2 clues")).toHaveLength(2);
    expect(screen.queryByText("Next clue")).toBeNull();
  });
  it("rejects corrupt drafts and honors only valid unique dates and clue indices", () => {
    localStorage.setItem(
      key + ".closer",
      JSON.stringify({
        version: 1,
        misses: [
          null,
          { year: -4, clue: 0 },
          { year: -4, clue: 1 },
          { year: 0, clue: 0 },
          { year: 2, clue: 2 },
          { year: 1, clue: 1 },
        ],
        era: "garbage",
        text: "-3",
        clue: -2,
        solved: 40,
      }),
    );
    expect(loadTrail(key + ".closer", 2, 1)).toEqual({
      version: 1,
      misses: [{ year: -4, clue: 0 }],
      clue: 0,
      era: "AD",
      text: "",
      solved: undefined,
    });
    render(<Closer answer={1} events={clues} draftId={key} />);
    expect(screen.getByText(clues[0])).toBeVisible();
    fireEvent.click(screen.getByText("Next clue"));
    expect(screen.getByText(clues[1])).toBeVisible();
    expect(document.querySelector("[data-print]")).toBeNull();
  });
});
