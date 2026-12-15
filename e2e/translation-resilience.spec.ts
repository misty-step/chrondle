/**
 * In-page translation resilience — Sentry CHRONDLE-E and PRODUCT P-22.
 *
 * Chrome / Google Translate swaps every Text node for <font><font>…</font></font>
 * and does so asynchronously: it reads the text, fetches a translation, then
 * paints it. Two failures followed:
 * - React still owned the detached originals, so deleting one threw
 *   `NotFoundError: Failed to execute 'removeChild' on 'Node'` and replaced the
 *   game (or the whole app) with an error boundary.
 * - A translation that landed after fast typing painted a stale range/width
 *   over React's latest one (inputs said 1900–1949, summary said 1–1900 AD).
 *
 * This spec installs a translator with real network-like latency after
 * hydration and plays the end-user stories that broke: typing a classic range
 * at speed, and switching to Order from the mode dropdown.
 *
 *   TEST_SKIP_SERVER=1 NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_… \
 *     bunx playwright test e2e/translation-resilience.spec.ts --project=chromium
 */
import { test, expect, type Page } from "@playwright/test";
import { seedAnonymousClerkVisitor } from "./fixtures/anonymousClerk";
import { resumeLegacyRange } from "./fixtures/legacyRange";

declare global {
  interface Window {
    __startPageTranslation: (latencyMs: number) => void;
  }
}

/** Translator latency for a round trip to the translation service. */
const TRANSLATION_LATENCY_MS = 150;

async function installTranslator(page: Page) {
  await page.addInitScript(() => {
    // Like Google Translate: translate="no" / .notranslate subtrees are skipped.
    const SKIP = '[translate="no"], .notranslate, script, style, title, font';
    const translatable = (root: Node): Text[] => {
      if (root.nodeType === Node.TEXT_NODE) {
        const text = root as Text;
        return text.nodeValue?.trim() && !text.parentElement?.closest(SKIP) ? [text] : [];
      }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      while (walker.nextNode()) nodes.push(...translatable(walker.currentNode));
      return nodes;
    };
    // Read now, paint later: the painted text is what was read, even if React
    // has changed the node since (a late, stale translation).
    const translate = (nodes: Text[], latencyMs: number) => {
      const reads = nodes.map((node) => ({ node, text: node.nodeValue ?? "" }));
      const paint = () => {
        for (const { node, text } of reads) {
          const parent = node.parentNode;
          if (!parent) continue;
          const outer = document.createElement("font");
          const inner = document.createElement("font");
          inner.textContent = text;
          outer.appendChild(inner);
          parent.replaceChild(outer, node);
        }
      };
      if (latencyMs > 0) setTimeout(paint, latencyMs);
      else paint();
    };
    window.__startPageTranslation = (latencyMs) => {
      translate(translatable(document.body), 0);
      new MutationObserver((records) => {
        const changed = records.flatMap((record) =>
          record.type === "characterData"
            ? translatable(record.target)
            : Array.from(record.addedNodes).flatMap(translatable),
        );
        if (changed.length > 0) translate(changed, latencyMs);
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    };
  });
}

/** Every console error, uncaught error, failed or 4xx/5xx subresource. */
function collectPageProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  page.on("requestfailed", (request) => {
    const error = request.failure()?.errorText ?? "";
    // Next.js cancels in-flight route prefetches when the page navigates.
    const cancelledPrefetch = error === "net::ERR_ABORTED" && request.url().includes("_rsc=");
    if (!cancelledPrefetch) problems.push(`failed: ${request.url()} ${error}`);
  });
  return problems;
}

async function openTranslatedClassic(
  page: Page,
  baseURL: string,
  latencyMs: number,
  mode: "year" | "legacy" = "year",
) {
  await seedAnonymousClerkVisitor(page.context(), baseURL);
  await installTranslator(page);
  await page.goto("/classic");
  if (mode === "legacy") {
    await resumeLegacyRange(page);
  } else {
    await expect(page.getByRole("textbox", { name: "Year", exact: true })).toBeEditable({
      timeout: 30000,
    });
  }
  await page.evaluate((latency) => window.__startPageTranslation(latency), latencyMs);
  await expect(page.locator("font").first()).toBeAttached();
}

function rangeReadout(page: Page) {
  return page.getByRole("region", { name: "Your range" }).locator('[aria-live="polite"]');
}

async function expectSettledRange(page: Page) {
  const readout = rangeReadout(page);
  const expectReadout = async () => {
    await expect(page.getByRole("textbox", { name: "Start year" })).toHaveValue("1900");
    await expect(page.getByRole("textbox", { name: "End year" })).toHaveValue("1949");
    await expect(readout.getByText("1900–1949 AD", { exact: true })).toBeVisible();
    await expect(readout.getByText("50 years wide", { exact: true })).toBeVisible();
    await expect(readout.getByText("96 pts if correct", { exact: true })).toBeVisible();
    await expect(readout).not.toContainText("1–1900");
    await expect(readout).not.toContainText("1,900");
  };
  await expectReadout();
  // Every in-flight translation has landed by now; none may repaint a stale value.
  await page.waitForTimeout(TRANSLATION_LATENCY_MS * 4);
  await expectReadout();
}

test.describe("Translated pages keep the game alive @translation", () => {
  test("typing a classic range on a translated page shows the live summary", async ({
    page,
    baseURL,
  }) => {
    const problems = collectPageProblems(page);
    await openTranslatedClassic(page, baseURL!, 0, "legacy");

    const start = page.getByRole("textbox", { name: "Start year" });
    const end = page.getByRole("textbox", { name: "End year" });
    await start.pressSequentially("1900");
    await end.pressSequentially("1949");
    await expectSettledRange(page);

    await end.fill("");
    await expect(page.getByText(/Up to 250 years wide/)).toBeVisible();
    await start.fill("abc");
    await end.click();
    await expect(page.getByText(/Enter a whole year from .+ to .+\./)).toBeVisible();
    await start.fill("1900");
    await end.fill("1949");
    await expectSettledRange(page);

    await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /review range|submit range/i })).toBeEnabled();
    expect(problems).toEqual([]);
  });

  for (const delay of [0, 50, 75]) {
    test(`fast typing at ${delay}ms/key settles on the typed range while translation lags`, async ({
      page,
      baseURL,
    }) => {
      const problems = collectPageProblems(page);
      await openTranslatedClassic(page, baseURL!, TRANSLATION_LATENCY_MS, "legacy");

      await page.getByRole("textbox", { name: "Start year" }).pressSequentially("1900", { delay });
      await page.getByRole("textbox", { name: "End year" }).pressSequentially("1949", { delay });

      await expectSettledRange(page);
      await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
      expect(problems).toEqual([]);
    });
  }
});

for (const viewport of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test.describe(`Translated mode switch on ${viewport.name} @translation`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("switching from Classic to Order shows the Order board", async ({ page, baseURL }) => {
      const problems = collectPageProblems(page);
      await openTranslatedClassic(page, baseURL!, TRANSLATION_LATENCY_MS);

      const year = page.getByRole("textbox", { name: "Year", exact: true });
      await year.pressSequentially("1949");
      await page.getByRole("button", { name: /next clue/i }).click();
      await page.waitForTimeout(TRANSLATION_LATENCY_MS * 4);
      await expect(year).toHaveValue("1949");
      await expect(page.getByRole("button", { name: "Guess", exact: true })).toBeEnabled();

      await page.getByRole("link", { name: /^order$/i }).click();
      await page.waitForURL(/\/order$/);
      const gaps = page.getByRole("region", { name: "Timeline" }).getByRole("button");
      await expect(gaps).toHaveCount(2, { timeout: 30000 });
      await expect(gaps.first()).toBeEnabled();
      await expect(page.getByText(/Preparing your Order session|Loading Order puzzle/)).toHaveCount(
        0,
      );
      await expect(page.getByText(/something went wrong|Order is unavailable/i)).toHaveCount(0);
      // Leaving /classic unmounted the translated header without throwing.
      await expect(page.getByRole("textbox", { name: "Year", exact: true })).toHaveCount(0);
      expect(problems).toEqual([]);
    });
  });
}
