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
      { url: "/favicon-16x16.png?v=glass", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png?v=glass", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico?v=glass", sizes: "any" },
      { url: "/favicon.svg?v=glass", sizes: "any", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=glass", sizes: "180x180", type: "image/png" }],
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
