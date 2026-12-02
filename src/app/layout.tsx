import localFont from "next/font/local";
import "./globals.css";

const outfit = localFont({
  src: "./fonts/Outfit.ttf",
  weight: "400 700",
  variable: "--font-outfit",
  display: "swap",
});

const karla = localFont({
  src: "./fonts/Karla.ttf",
  weight: "400 700",
  variable: "--font-karla",
  display: "swap",
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // translate="no": browser page translation replaces React-owned text nodes
    // with <font> wrappers, so React's next commit throws NotFoundError
    // (removeChild/insertBefore) and the game error boundary unmounts the board.
    // Sentry chrondle#7878756451. Guarded by src/app/__tests__/layout.test.tsx.
    <html lang="en" translate="no" className={`${outfit.variable} ${karla.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
