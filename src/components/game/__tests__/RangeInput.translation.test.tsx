import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { beginPageTranslation, translatePage } from "@/test/pageTranslation";
import { RangeInput } from "../RangeInput";

// Regression for Sentry CHRONDLE-E: a translated page crashed the classic game
// with `NotFoundError: Failed to execute 'removeChild'` as soon as a player
// finished typing a range, because React deleted multi-part text nodes that the
// translator had already replaced.

const startInput = () => screen.getByRole("textbox", { name: "Start year" });
const endInput = () => screen.getByRole("textbox", { name: "End year" });
const readout = () => document.querySelector('[aria-live="polite"]')!;

function typeRange(start: string, end: string) {
  fireEvent.change(startInput(), { target: { value: start } });
  translatePage();
  fireEvent.change(endInput(), { target: { value: end } });
  translatePage();
}

describe("RangeInput under in-page translation", () => {
  it("keeps the range summary alive when a translated hint gives way to a range", () => {
    render(<RangeInput onCommit={vi.fn()} isOneGuessMode />);
    expect(translatePage()).toBeGreaterThan(0);

    typeRange("1900", "1949");

    expect(startInput()).toHaveValue("1900");
    expect(readout()).toHaveTextContent("1900–1949 AD50 years wide96 pts if correct");
  });

  it("never lets a late translation paint stale numbers over the latest range", () => {
    render(<RangeInput onCommit={vi.fn()} isOneGuessMode />);
    fireEvent.change(startInput(), { target: { value: "1900" } });

    // Fast typing: each keystroke starts a translation that lands only after
    // the next keystrokes have already re-rendered the readout.
    const inFlight = ["1", "19", "194", "1949"].map((value) => {
      fireEvent.change(endInput(), { target: { value } });
      return beginPageTranslation();
    });
    inFlight.forEach((translation) => translation.land());

    expect(endInput()).toHaveValue("1949");
    expect(readout()).toHaveTextContent("1900–1949 AD50 years wide96 pts if correct");
    expect(readout()).not.toHaveTextContent(/1–1900|1,900|years wide.*years wide/);
  });

  it("marks the range, width and points readouts as untranslatable", () => {
    render(<RangeInput onCommit={vi.fn()} />);
    typeRange("1900", "1949");

    for (const value of ["1900–1949 AD", "50", "96"]) {
      const element = screen.getByText(value);
      expect(element).toHaveAttribute("translate", "no");
      expect(element).toHaveClass("notranslate");
    }
  });

  it("survives clearing, widening past the limit, and invalid years while translated", () => {
    render(<RangeInput onCommit={vi.fn()} />);
    translatePage();

    typeRange("1900", "1949");
    typeRange("1900", "");
    expect(screen.getByText(/Up to 250 years wide/)).toBeInTheDocument();

    typeRange("1", "1949");
    expect(screen.getByRole("alert")).toHaveTextContent("Narrow your range to 250 years or fewer.");

    typeRange("1900", "1949");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.change(startInput(), { target: { value: "abc" } });
    fireEvent.blur(startInput());
    translatePage();
    expect(screen.getByRole("alert")).toHaveTextContent(/Enter a whole year from .+ to .+\./);

    fireEvent.change(startInput(), { target: { value: "1900" } });
    translatePage();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(endInput()).toHaveValue("1949");
  });
});
