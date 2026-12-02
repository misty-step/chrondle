/**
 * In-page translation resilience — Sentry CHRONDLE-E.
 *
 * Chrome / Google Translate swaps every Text node for <font><font>…</font></font>.
 * React still owns the detached originals, so any later deletion of one threw
 * `NotFoundError: Failed to execute 'removeChild' on 'Node'` and replaced the
 * game (or the whole app) with an error boundary. This spec installs the same
 * DOM rewrite after hydration and plays the real end-user stories that crashed
 * production: typing a classic range, and leaving a page with the mode dropdown.
 *
 *   bunx playwright test e2e/translation-resilience.spec.ts --project=chromium
 */
import { test, expect, type Page } from "@playwright/test";

declare global {
  interface Window {
    __startPageTranslation: () => void;
  }
}

async function installTranslator(page: Page) {
  await page.addInitScript(() => {
    const translate = (node: Node) => {
      const parent = node.parentNode;
      if (node.nodeType !== Node.TEXT_NODE || !parent || !node.nodeValue?.trim()) return;
      if (["SCRIPT", "STYLE", "TITLE", "FONT"].includes(parent.nodeName)) return;
      const outer = document.createElement("font");
      const inner = document.createElement("font");
      inner.textContent = node.nodeValue;
      outer.appendChild(inner);
      parent.replaceChild(outer, node);
    };
    const sweep = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes: Node[] = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(translate);
    };
    window.__startPageTranslation = () => {
      sweep(document.body);
      new MutationObserver((records) => {
        for (const record of records) {
          if (record.type === "characterData") translate(record.target);
          record.addedNodes.forEach((node) =>
            node.nodeType === Node.TEXT_NODE ? translate(node) : sweep(node),
          );
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    };
  });
}

function collectDomErrors(page: Page): string[] {
  const errors: string[] = [];
  const isDomError = (text: string) => /removeChild|insertBefore|NotFoundError/.test(text);
  page.on("pageerror", (error) => isDomError(error.message) && errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && isDomError(message.text())) errors.push(message.text());
  });
  return errors;
}

async function openTranslatedClassic(page: Page) {
  await installTranslator(page);
  await page.goto("/classic", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("textbox", { name: "Start year" })).toBeEnabled({ timeout: 30000 });
  await page.evaluate(() => window.__startPageTranslation());
  await expect(page.locator("font").first()).toBeAttached();
}

test.describe("Translated pages keep the game alive @translation", () => {
  test("typing a classic range on a translated page shows the live summary", async ({ page }) => {
    const domErrors = collectDomErrors(page);
    await openTranslatedClassic(page);

    const start = page.getByRole("textbox", { name: "Start year" });
    const end = page.getByRole("textbox", { name: "End year" });
    await start.pressSequentially("1900");
    await end.pressSequentially("1949");
    await expect(page.getByText("50 years wide")).toBeVisible();

    await end.fill("");
    await expect(page.getByText(/Up to 250 years wide/)).toBeVisible();
    await start.fill("abc");
    await end.click();
    await expect(page.getByText(/Enter a whole year from .+ to .+\./)).toBeVisible();
    await start.fill("1900");
    await end.fill("1949");

    await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /lock in range|submit range/i })).toBeEnabled();
    expect(domErrors).toEqual([]);
  });

  test("switching modes from a translated page navigates without crashing", async ({ page }) => {
    const domErrors = collectDomErrors(page);
    await openTranslatedClassic(page);

    await page.getByRole("combobox", { name: "Select game mode" }).click();
    await page.getByRole("option", { name: /order/i }).click();
    await page.waitForURL(/\/order/);

    // Leaving /classic unmounts the translated header; that teardown is what threw.
    await expect(page.getByRole("textbox", { name: "Start year" })).toHaveCount(0);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
    expect(domErrors).toEqual([]);
  });
});
