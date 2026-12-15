import { SessionThemeProvider } from "@/components/SessionThemeProvider";
import "./globals.css";
import "./almanac.css";
import "./shell.css";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <SessionThemeProvider>{children}</SessionThemeProvider>
      </body>
    </html>
  );
}
