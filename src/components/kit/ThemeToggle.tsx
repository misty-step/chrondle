"use client";

import { Sun, Moon } from "@/components/kit/icons";
import { useTheme } from "@/components/SessionThemeProvider";
import { playSound } from "@/lib/sound/soundEngine";

export function ThemeToggle() {
  const { currentTheme, override, setTheme } = useTheme();
  return (
    <label
      className="theme-picker"
      title={override ? "Theme" : "Following system (" + currentTheme + ")"}
    >
      {override === "dark" ? (
        <Moon size={18} aria-hidden />
      ) : override === "light" ? (
        <Sun size={18} aria-hidden />
      ) : (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.7" />
          <path d="M10 2a8 8 0 0 1 0 16Z" fill="currentColor" />
        </svg>
      )}
      <span aria-hidden="true">{override ?? "system"}</span>
      <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true">
        <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <select
        aria-label="Theme"
        value={override ?? "system"}
        onChange={(event) => {
          const choice = event.currentTarget.value;
          setTheme(choice === "light" || choice === "dark" ? choice : null);
          playSound("toggle", { variant: choice === "dark" ? "low" : "high" });
        }}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
