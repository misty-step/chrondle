import { expect, type Page } from "@playwright/test";

/** Exercise the actual guest draft reader against the previous release's storage format. */
export async function resumeLegacyRange(page: Page) {
  const year = page.getByRole("textbox", { name: "Year", exact: true });
  await expect(year).toBeEditable({ timeout: 20000 });
  // Input alone discovers this browser's local-day puzzle ID without submitting a guess.
  await year.fill("1800");
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) =>
      /^chrondle\.draft\.classic\.[^.]+\.guest\.closer$/.test(name),
    );
    if (!key) throw new Error("Missing Classic draft for this guest");
    const legacy = {
      key: `-3000:${new Date().getFullYear()}:internal`,
      start: { text: "1800", era: "AD", touched: true },
      end: { text: "", era: "AD", touched: false },
    };
    localStorage.setItem(key.slice(0, -".closer".length), JSON.stringify(legacy));
    localStorage.removeItem(key);
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Resume saved range" }).click();
  const start = page.getByRole("textbox", { name: "Start year" });
  await expect(start).toHaveValue("1800");
  await start.clear();
}
