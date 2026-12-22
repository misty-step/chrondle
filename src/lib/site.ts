import type { Metadata, Viewport } from "next";

export const SITE_PITCH =
  "A daily history puzzle: read the clues, guess the year. One real event per day, free at chrondle.app.";

/**
 * Single source of truth for site-wide identity and metadata.
 * Layouts import from here instead of redefining metadata inline.
 */
export const siteConfig = {
  name: "Chrondle",
  title: "Chrondle - Daily History Puzzle",
  description: SITE_PITCH,
  url: "https://chrondle.app",
} as const;

export const siteViewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6efdf" },
    { media: "(prefers-color-scheme: dark)", color: "#0b2025" },
  ],
};

export const siteMetadata: Metadata = {
  title: siteConfig.title,
  description: siteConfig.description,
  manifest: "/site.webmanifest",
  metadataBase: new URL(siteConfig.url),
  icons: {
    icon: [
      { url: "/favicon-16x16.png?v=folio", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png?v=folio", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico?v=folio", sizes: "any" },
      { url: "/favicon.svg?v=folio", sizes: "any", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=folio", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: siteConfig.name,
  },
  openGraph: {
    title: siteConfig.title,
    description: siteConfig.description,
    url: siteConfig.url,
    siteName: siteConfig.name,
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.title,
    description: siteConfig.description,
  },
};

/** What a chat app shows under a shared link: the puzzle it opens, never a clue or a year. */
export function invitation(mode: "Classic" | "Order" | "Table", number?: number): Metadata {
  const title = "Chrondle " + mode + (number ? " #" + number : "");
  const description =
    mode === "Table"
      ? "You’re invited to a history game with friends. Your first story is waiting. No account needed."
      : (mode === "Classic"
          ? "Can you find the year from the clues?"
          : "Can you put five stories in order?") + " Free, and no account needed.";
  return {
    title,
    description,
    openGraph: { ...siteMetadata.openGraph, title, description, url: undefined },
    twitter: { card: "summary_large_image", title, description },
  };
}
