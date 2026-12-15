import { expect, test } from "@playwright/test";

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 1200 },
]) {
  test(`the whole footer stays beyond the first screen at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    for (const path of ["/?all=1", "/table"]) {
      await page.goto(path);
      const footer = page.getByRole("contentinfo");
      await expect(footer).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const top = await footer.evaluate((node) => node.getBoundingClientRect().top);
      expect(top, path).toBeGreaterThanOrEqual(viewport.height);

      const contact = footer.getByRole("link", { name: "Contact", exact: true });
      await contact.scrollIntoViewIfNeeded();
      await expect(contact).toBeInViewport();
      await expect(footer).not.toContainText("@");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        viewport.width,
      );
    }
  });
}
