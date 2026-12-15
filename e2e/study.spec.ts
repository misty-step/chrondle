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
  await expect(page.getByText("Earlier than 1910")).toBeVisible();
  await switchStudy(page, "One bet");
  await expect(year).toHaveValue("1890");
  await expect(page.getByText("Iron above Paris", { exact: false })).toHaveCount(0);
  await page.getByRole("button", { name: /Bet on 1885/ }).click();
  await expect(page.getByText("85 points")).toBeVisible();
  await switchStudy(page, "Closer");
  await year.fill("1904");
  await year.press("Enter");
  await expect(page.getByText("Within five years", { exact: true })).toBeVisible();
  await switchStudy(page, "Time Walk");
  await page.getByRole("button", { name: /After 80 AD/ }).click();
  await expect(page.getByText("Correct", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Next card/ }).click();
  await page.getByRole("button", { name: /Before 80 AD/ }).click();
  await expect(page.getByRole("button", { name: /776 BC/ })).toBeVisible();
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => /draft|streak|puzzle/.test(key)),
    ),
  ).toEqual([]);
});

test("system is a reversible choice and follows a live change", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/study#walk");
  await expect(page.getByRole("button", { name: /After 80 AD/ })).toBeVisible();
  const picker = page.getByRole("combobox", { name: "Theme" });
  await expect(picker).toHaveValue("system");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await picker.selectOption("light");
  await page.reload();
  await expect(picker).toHaveValue("light");
  await expect(page.locator("html")).toHaveClass(/light/);
  await picker.selectOption("system");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveClass(/light/);
});
