import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SessionThemeProvider } from "@/components/SessionThemeProvider";
import { ThemeToggle } from "../ThemeToggle";

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("light", "dark", "theme-loaded");
});

describe("ThemeToggle", () => {
  it("changes the displayed theme without losing keyboard focus", async () => {
    const user = userEvent.setup();
    render(
      <SessionThemeProvider>
        <ThemeToggle />
      </SessionThemeProvider>,
    );
    const picker = screen.getByRole("combobox", { name: "Theme" });
    expect(picker).toHaveValue("system");
    await user.tab();
    expect(picker).toHaveFocus();
    await user.selectOptions(picker, "dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(picker).toHaveFocus();
    await user.selectOptions(picker, "light");
    expect(document.documentElement).toHaveClass("light");
    await user.selectOptions(picker, "system");
    expect(picker).toHaveValue("system");
    expect(picker).toHaveFocus();
  });
});
