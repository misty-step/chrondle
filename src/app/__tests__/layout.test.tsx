import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { siteMetadata } from "@/lib/site";

vi.mock("next/font/local", () => ({
  default: () => ({ variable: "font-stub" }),
}));

import RootLayout from "../layout";

// Sentry chrondle#7878756451: browser page translation swaps React-owned Text
// nodes for <font> wrappers; React's next commit then calls removeChild on a
// detached node, throws NotFoundError, and the game error boundary replaces the
// board. The document must opt out of machine translation.
describe("root document translation opt-out", () => {
  it("marks <html> translate=no so translators leave React-owned text nodes alone", () => {
    const markup = renderToStaticMarkup(
      <RootLayout>
        <p>Up to 250 years wide.</p>
      </RootLayout>,
    );

    expect(markup).toMatch(/^<html[^>]*\btranslate="no"/);
    expect(markup).toMatch(/^<html[^>]*\blang="en"/);
  });

  it("emits Google's notranslate meta for Chrome's translate bar", () => {
    expect(siteMetadata.other).toMatchObject({ google: "notranslate" });
  });
});
