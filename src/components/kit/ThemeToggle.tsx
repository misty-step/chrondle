"use client";

import { CircleHalf, Moon, Sun } from "@/components/kit/icons";
import { useTheme } from "@/components/SessionThemeProvider";
import { playSound } from "@/lib/sound/soundEngine";

const themes = {
  system: { label: "System", icon: CircleHalf, next: "light" },
  light: { label: "Light", icon: Sun, next: "dark" },
  dark: { label: "Dark", icon: Moon, next: "system" },
} as const;

export function ThemeToggle() {
  const { override, setTheme } = useTheme();
  const { label, icon: Icon, next } = themes[override ?? "system"];
  const action = `Theme: ${label}. Switch to ${themes[next].label}`;

  return (
    <button
      type="button"
      className="theme-switch"
      title={action}
      aria-label={action}
      onClick={() => {
        setTheme(next === "system" ? null : next);
        playSound("toggle", { variant: next === "dark" ? "low" : "high" });
      }}
    >
      <Icon size={18} weight="bold" aria-hidden="true" />
    </button>
  );
}
