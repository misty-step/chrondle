import { test, expect } from "@playwright/test";

test.describe("Classic game flow @happy-path", () => {
  test("opens a single-year Classic puzzle from the gallery", async ({ page }) => {
    await page.goto("/?all=1");
    await page.getByRole("button", { name: /play classic/i }).click();
    await page.waitForURL(/\/classic/);
    await expect(page.getByRole("textbox", { name: "Year", exact: true })).toBeEditable({
      timeout: 15000,
    });
    await expect(page.getByRole("textbox", { name: /start year|end year/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /review range/i })).toHaveCount(0);
  });

  test("reading a clue and changing eras preserve a draft without costing a guess", async ({
    page,
  }) => {
    await page.goto("/classic");
    const year = page.getByRole("textbox", { name: "Year", exact: true });
    await expect(year).toBeEditable({ timeout: 15000 });
    await year.fill("490");
    await page.getByRole("radio", { name: /^AD/ }).focus();
    await page.keyboard.press("ArrowLeft");
    const bc = page.getByRole("radio", { name: /^BC/ });
    await expect(bc).toBeFocused();
    await expect(bc).toBeChecked();
    await page.getByRole("button", { name: /next clue/i }).click();
    await expect(year).toHaveValue("490");
    await expect(page.getByRole("button", { name: "Guess", exact: true })).toBeEnabled();
    const guesses = page.getByRole("list", { name: "Your guesses" }).getByRole("listitem");
    await expect(guesses).toHaveCount(0);
    await page.goto("/");
    await page.getByRole("button", { name: "Resume Classic" }).click();
    await expect(year).toHaveValue("490");
    await expect(bc).toBeChecked();
  });

  test("a guest can resume a past edition independently of today's draft", async ({ page }) => {
    await page.goto("/classic");
    const year = page.getByRole("textbox", { name: "Year", exact: true });
    await year.fill("1820");
    await page.goto("/archive");
    const past = page.locator(".archive-list a").first();
    await past.click();
    await expect(year).toHaveValue("");
    await year.fill("1704");
    await page.goto("/archive");
    await expect(past).toContainText("Resume");
    await past.click();
    await expect(year).toHaveValue("1704");
    await page.goto("/classic");
    await expect(year).toHaveValue("1820");
  });
});
