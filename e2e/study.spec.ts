import { test, expect, type Page } from "@playwright/test";

async function switchStudy(page: Page, name: string) {
  const link = page.getByRole("link", { name, exact: true });
  await link.click();
  await expect(link).toHaveAttribute("aria-current", "page");
}

test("the three studies hold separate progress without spending a daily attempt", async ({
  page,
}) => {
  await page.goto("/study#bet");
  await expect(page.locator("html")).toHaveClass(/theme-loaded/);
  const year = page.getByRole("textbox", { name: "Year" });
  await year.fill("1890");
  await page.getByRole("button", { name: "±5", exact: true }).click();
  await switchStudy(page, "Closer");
  await year.fill("1910");
  await year.press("Enter");
  const guesses = page.getByRole("list", { name: "Your guesses" }).getByRole("listitem");
  await expect(guesses.filter({ hasText: "1910" })).toContainText("Earlier");
  await switchStudy(page, "One bet");
  await expect(year).toHaveValue("1890");
  await expect(page.getByText("Iron above Paris", { exact: false })).toHaveCount(0);
  await page.getByRole("button", { name: /Bet on 1885/ }).click();
  await expect(page.getByText("85 points")).toBeVisible();
  await switchStudy(page, "Closer");
  await year.fill("1904");
  await year.press("Enter");
  await expect(guesses).toHaveCount(2);
  await expect(guesses.filter({ hasText: "1904" })).toContainText("Earlier");
  await year.fill("1902");
  await year.press("Enter");
  await expect(guesses.filter({ hasText: "1902" })).toContainText("Later");
  await year.fill("1903");
  await year.press("Enter");
  const closer = page.getByRole("region", { name: "Closer", exact: true });
  await expect(closer).toContainText("Exactly right");
  await expect(closer).toContainText("4 guesses");
  await switchStudy(page, "Time Walk");
  await page.getByRole("button", { name: /After 80 AD/ }).click();
  await expect(
    page.getByRole("region", { name: "Time Walk" }).getByText("Correct", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Next card/ }).click();
  await page.getByRole("button", { name: /Before 80 AD/ }).click();
  await expect(page.getByRole("button", { name: /776 BC/ })).toBeVisible();
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => /draft|streak|puzzle/.test(key)),
    ),
  ).toEqual([]);
});

test("One bet gives an explicit verdict on an exact prediction", async ({ page }) => {
  await page.goto("/study#bet");
  await expect(page.locator("html")).toHaveClass(/theme-loaded/);
  await page.getByRole("textbox", { name: "Year", exact: true }).fill("1889");
  await page.getByRole("button", { name: /Bet on 1889/ }).click();
  await expect(page.getByRole("region", { name: "One bet" })).toContainText("Exactly right");
});

test("system is a reversible choice and follows a live change", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/study#walk");
  await expect(page.getByRole("button", { name: /After 80 AD/ })).toBeVisible();
  const toggle = page.getByRole("button", { name: /^Theme:/ });
  await expect(toggle).toHaveAccessibleName("Theme: System. Switch to Light");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Theme: Light. Switch to Dark");
  await page.reload();
  await expect(toggle).toHaveAccessibleName("Theme: Light. Switch to Dark");
  await expect(page.locator("html")).toHaveClass(/light/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Theme: Dark. Switch to System");
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Theme: System. Switch to Light");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveClass(/light/);
});
