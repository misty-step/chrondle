import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SessionThemeProvider } from "@/components/SessionThemeProvider";
import { playSound } from "@/lib/sound/soundEngine";
import { ThemeToggle } from "../ThemeToggle";

vi.mock("@/lib/sound/soundEngine", () => ({ playSound: vi.fn() }));

afterEach(() => {
  cleanup();
  localStorage.removeItem("chrondle.theme");
  document.documentElement.classList.remove("light", "dark", "theme-loaded");
  vi.clearAllMocks();
});

function renderToggle() {
  render(
    <SessionThemeProvider>
      <ThemeToggle />
    </SessionThemeProvider>,
  );
  return screen.getByRole("button");
}

describe("ThemeToggle", () => {
  it("cycles one icon by keyboard and pointer without losing focus", async () => {
    const user = userEvent.setup();
    const button = renderToggle();
    expect(button).toHaveAccessibleName("Theme: System. Switch to Light");
    expect(button.textContent).toBe("");
    expect(button.querySelectorAll("svg")).toHaveLength(1);

    await user.tab();
    await user.keyboard("{Enter}");
    expect(button).toHaveAccessibleName("Theme: Light. Switch to Dark");
    expect(document.documentElement).toHaveClass("light");
    expect(button).toHaveFocus();

    await user.keyboard(" ");
    expect(button).toHaveAccessibleName("Theme: Dark. Switch to System");
    expect(document.documentElement).toHaveClass("dark");
    expect(button).toHaveFocus();

    await user.click(button);
    expect(button).toHaveAccessibleName("Theme: System. Switch to Light");
    expect(localStorage.getItem("chrondle.theme")).toBeNull();
    expect(playSound).toHaveBeenCalledTimes(3);
  });

  it("resumes the player's explicit preference", () => {
    localStorage.setItem("chrondle.theme", "dark");
    expect(renderToggle()).toHaveAccessibleName("Theme: Dark. Switch to System");
    expect(document.documentElement).toHaveClass("dark");
  });
});
