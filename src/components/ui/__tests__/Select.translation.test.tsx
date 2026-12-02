import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { translatePage } from "@/test/pageTranslation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../select";

// Regression for Sentry CHRONDLE-E: Radix portals the selected item's text into
// the trigger. As a bare string, that portal child was a Text node the
// translator replaced, so unmounting the header (any route change) or changing
// the selected mode threw `NotFoundError: Failed to execute 'removeChild'`.

function ModeSelect({ value }: { value: string }) {
  return (
    <Select value={value}>
      <SelectTrigger aria-label="Select game mode">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="classic">Classic</SelectItem>
        <SelectItem value="order">Order</SelectItem>
      </SelectContent>
    </Select>
  );
}

describe("Select under in-page translation", () => {
  it("unmounts cleanly after the selected value was translated", () => {
    const { unmount } = render(<ModeSelect value="classic" />);
    expect(screen.getByRole("combobox", { name: "Select game mode" })).toHaveTextContent("Classic");
    expect(translatePage()).toBeGreaterThan(0);

    expect(() => unmount()).not.toThrow();
  });

  it("switches the selected value after the previous one was translated", () => {
    const { rerender } = render(<ModeSelect value="classic" />);
    translatePage();

    rerender(<ModeSelect value="order" />);

    expect(screen.getByRole("combobox", { name: "Select game mode" })).toHaveTextContent("Order");
  });
});
