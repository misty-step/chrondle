import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { translatePage } from "@/test/pageTranslation";
import { RangeInput } from "../RangeInput";

// Regression for Sentry CHRONDLE-E: a translated page crashed the classic game
// with `NotFoundError: Failed to execute 'removeChild'` as soon as a player
// finished typing a range, because React deleted multi-part text nodes that the
// translator had already replaced.

const startInput = () => screen.getByRole("textbox", { name: "Start year" });
const endInput = () => screen.getByRole("textbox", { name: "End year" });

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
    expect(screen.getByText("50 years wide")).toBeInTheDocument();
    expect(screen.getByText(/pts if correct/)).toBeInTheDocument();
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
