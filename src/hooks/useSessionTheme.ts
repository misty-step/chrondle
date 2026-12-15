"use client";

import { useState, useSyncExternalStore } from "react";
import { useHydrated } from "@/hooks/useClientSnapshot";

type ThemeOverride = "light" | "dark" | null;
const key = "chrondle.theme";
const query = "(prefers-color-scheme: dark)";

function savedTheme(): ThemeOverride {
  try {
    const value = localStorage.getItem(key);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function subscribeToSystemTheme(onChange: () => void) {
  const media = window.matchMedia?.(query);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

export function useSessionTheme() {
  const isMounted = useHydrated();
  const [choice, setChoice] = useState<ThemeOverride>(savedTheme);
  const override = isMounted ? choice : null;
  const systemTheme = useSyncExternalStore<"light" | "dark">(
    subscribeToSystemTheme,
    () => (window.matchMedia?.(query).matches ? "dark" : "light"),
    () => "light",
  );
  function setTheme(value: ThemeOverride) {
    setChoice(value);
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Private browsing may allow only the in-memory choice.
    }
  }
  return { override, systemTheme, currentTheme: override ?? systemTheme, setTheme, isMounted };
}
