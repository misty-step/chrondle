import { siteMetadata, siteViewport } from "@/lib/site";
import { SessionThemeProvider } from "@/components/SessionThemeProvider";
import "./globals.css";
import "./almanac.css";
import "./shell.css";
import "./notes.css";

export const metadata = siteMetadata;
export const viewport = siteViewport;
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <SessionThemeProvider>{children}</SessionThemeProvider>
      </body>
    </html>
  );
}
