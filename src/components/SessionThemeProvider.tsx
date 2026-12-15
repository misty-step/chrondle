"use client";

import { createContext, useContext, useLayoutEffect } from "react";
import { useSessionTheme } from "@/hooks/useSessionTheme";

const SessionThemeContext = createContext<ReturnType<typeof useSessionTheme> | undefined>(
  undefined,
);

export function useTheme() {
  const context = useContext(SessionThemeContext);
  if (!context) throw new Error("useTheme requires a SessionThemeProvider");
  return context;
}

export function SessionThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSessionTheme();
  useLayoutEffect(() => {
    if (!theme.isMounted) return;
    const root = document.documentElement;
    root.classList.toggle("light", theme.currentTheme === "light");
    root.classList.toggle("dark", theme.currentTheme === "dark");
    root.classList.add("theme-loaded");
  }, [theme.currentTheme, theme.isMounted]);
  return <SessionThemeContext.Provider value={theme}>{children}</SessionThemeContext.Provider>;
}
