import { test, expect } from "@playwright/test";

test.describe("Order placements @order-reorder", () => {
  test("a keyboard placement survives reload and the next card stays hidden until dealt", async ({
    page,
  }) => {
    await page.goto("/order");
    const gaps = page.getByRole("region", { name: "Timeline" }).getByRole("button");
    await expect(gaps).toHaveCount(2, { timeout: 20000 });
    await gaps.first().focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    const date = await page.getByRole("heading", { level: 1 }).innerText();
    await expect(gaps).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(date);
    await page.getByRole("button", { name: /Next story/ }).click();
    await expect(gaps).toHaveCount(3);
  });

  test("every gap is thumb-sized and the final score restores", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/order");
    const gaps = page.getByRole("region", { name: "Timeline" }).getByRole("button");
    for (let round = 1; round <= 5; round++) {
      await expect(gaps).toHaveCount(round + 1, { timeout: 20000 });
      for (const gap of await gaps.all())
        expect((await gap.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await gaps.last().click();
      await page
        .getByRole("button", { name: round < 5 ? /Next story/ : /Finish timeline/ })
        .click();
    }
    const score = page.getByRole("heading", { level: 1 });
    await expect(score).toHaveText(/\d+ \/ 5/);
    const streak = page.getByLabel("Come back tomorrow");
    await expect(streak).toContainText("1-day streak");
    const value = await score.innerText();
    await page.reload();
    await expect(score).toHaveText(value);
    await expect(streak).toContainText("1-day streak");
    await page.goto("/");
    await expect(page.getByRole("button", { name: "View Order result" })).toBeVisible();
    await expect(page.locator(".edition-tail")).toContainText("1-day streak");
  });
});
