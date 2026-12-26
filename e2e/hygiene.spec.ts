import { expect, test } from "@playwright/test";

// Run against the complete app (TEST_BASE_URL and TEST_SKIP_SERVER=1).
// The Next-only dev server lacks the Worker session and print services.

const pages = [
  ["/", 'section[aria-label="Choose a game"]'],
  ["/classic", 'input[aria-label="Year"]'],
  ["/order", 'section[aria-label="Timeline"]'],
  ["/archive", ".archive-list a"],
  ["/archive/order", ".archive-list a"],
] as const;

for (const width of [390, 1440]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`public games and archives at ${width}px in ${colorScheme}`, async ({ page }) => {
      test.setTimeout(60_000);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
      await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
      await page.emulateMedia({ colorScheme });
      for (const [path, ready] of pages) {
        await page.goto(path);
        await expect(page.locator(ready).first()).toBeVisible();
        await expect(page.locator("html")).toHaveClass(new RegExp(colorScheme));
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeAttached();
        const url = "https://chrondle.app" + (path === "/" ? "" : path);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", url);
        await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", url);
        const preview = await page.locator('meta[property="og:image"]').getAttribute("content");
        expect(preview).toMatch(/^https:\/\/chrondle\.app\/opengraph-image/);
        await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
          "content",
          preview!,
        );
        if (path.startsWith("/archive")) {
          await expect(page.getByRole("link", { name: "Next page" })).toHaveAttribute(
            "href",
            path + "?page=2",
          );
          await expect(page.getByRole("button", { name: "Previous page" })).toBeDisabled();
        }
        await page.evaluate(() => document.fonts.ready);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
          path,
        ).toBe(0);
        if (width === 390) {
          const small = await page
            .locator("button:visible, a:visible, input:visible, select:visible")
            .evaluateAll((nodes) =>
              nodes.flatMap((node) => {
                // The associated label activates the checkbox across its whole row.
                const target =
                  node instanceof HTMLInputElement && node.type === "checkbox"
                    ? (node.labels?.[0] ?? node)
                    : node;
                const { width, height } = target.getBoundingClientRect();
                return width < 44 || height < 44
                  ? [{ element: node.outerHTML.slice(0, 120), width, height }]
                  : [];
              }),
            );
          expect(small, path).toEqual([]);
        }
        expect(errors, path).toEqual([]);
      }
    });
  }
}

test.describe("Table link previews", () => {
  test.use({ javaScriptEnabled: false, userAgent: "Twitterbot/1.0" });

  test("the public page and invites share one room-independent image", async ({ page }) => {
    const canonical = "https://chrondle.app/table";
    async function previewFor(path: string) {
      await page.goto(path);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
      const image = page.locator('head meta[property="og:image"]');
      await expect(image).toHaveAttribute(
        "content",
        /^https:\/\/chrondle\.app\/table\/opengraph-image/,
      );
      const preview = (await image.getAttribute("content"))!;
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", preview);
      return preview;
    }

    const preview = await previewFor("/table");
    expect(await previewFor("/table?room=TEST")).toBe(preview);

    // Fetch from the build under test, keeping Next's generated cache key.
    const { pathname, search } = new URL(preview);
    const response = await page.request.get(pathname + search);
    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toContain("image/png");
  });
});
