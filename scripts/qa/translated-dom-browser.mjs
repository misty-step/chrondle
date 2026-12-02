// Sentry chrondle#7878756451 browser check: play Classic while a page translator rewrites the DOM.
// Runs against the built app + synthetic loopback backend (scripts/qa/classic-preservation-fixture.mjs),
// started exactly as docs/evidence/classic-save-preservation/2026-10-21/README.md describes.
//
// The translator mirrors Chrome/Google page translation: every Text node whose element is in
// translate mode (HTMLElement.translate, the HTML-standard opt-out honored by Chrome and Edge)
// is replaced by <font><font>text</font></font>, including text React inserts later.
// Before the fix, React's next commit calls removeChild on a detached Text node and the game
// error boundary replaces the board. Run headed (DISPLAY set) for video evidence.
//
//   bun scripts/qa/translated-dom-browser.mjs [outDir]
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.CHRONDLE_BASE_URL ?? "http://localhost:43161";
const out = process.argv[2] ?? "/tmp/chrondle-translated-dom";
const headless = !process.env.DISPLAY;
const evidence = { base, headless, steps: [], pageErrors: [], consoleErrors: [], badResponses: [] };

const CLERK_SIGNED_OUT = () => {
  const clerk = {
    loaded: true,
    status: "ready",
    user: null,
    session: null,
    organization: null,
    telemetry: { record() {} },
    client: { sessions: [] },
    version: "synthetic",
    load: async () => {},
    addListener(fn) {
      fn({ user: null, session: null, organization: null, client: this.client });
      return () => {};
    },
    on(event, fn, options) {
      if (options?.notify) fn(event === "status" ? "ready" : "idle");
    },
    off() {},
    __unstable__updateProps() {},
    buildSignInUrl: () => "/sign-in",
    buildSignUpUrl: () => "/sign-up",
  };
  window.Clerk = new Proxy(clerk, { get: (t, k) => (k in t ? t[k] : () => {}) });
};

const PAGE_TRANSLATOR = () => {
  window.__cspViolations = [];
  document.addEventListener("securitypolicyviolation", (e) =>
    window.__cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`),
  );
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "FONT"]);
  const stats = { rewritten: 0, skippedOptOut: 0 };
  const translateText = (text) => {
    const parent = text.parentElement;
    if (!parent || SKIP.has(parent.nodeName) || !text.nodeValue.trim()) return;
    if (!parent.translate) {
      stats.skippedOptOut++;
      return;
    }
    const outer = document.createElement("font");
    const inner = document.createElement("font");
    outer.style.verticalAlign = inner.style.verticalAlign = "inherit";
    inner.textContent = text.nodeValue;
    outer.appendChild(inner);
    parent.replaceChild(outer, text);
    stats.rewritten++;
  };
  const walk = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach(translateText);
  };
  window.__translatePage = () => {
    walk(document.body);
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (node.nodeType === Node.TEXT_NODE) translateText(node);
          else if (node.nodeType === Node.ELEMENT_NODE && node.nodeName !== "FONT") walk(node);
        }
    }).observe(document.body, { childList: true, subtree: true });
    return stats;
  };
  window.__translatorStats = () => stats;
};

async function journey(browser, viewport, label) {
  const context = await browser.newContext({
    viewport,
    recordVideo: { dir: `${out}/video-${label}`, size: viewport },
    isMobile: viewport.width < 500,
    hasTouch: viewport.width < 500,
  });
  await context.addCookies([
    { name: "__clerk_db_jwt", value: "synthetic-local-fixture", url: base },
    { name: "__client_uat", value: "0", url: base },
  ]);
  // Loopback only: third parties (Clerk, analytics) get an inert 200, never the network.
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["127.0.0.1", "localhost"].includes(url.hostname) && !url.pathname.startsWith("/ingest"))
      return route.continue();
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await context.routeWebSocket(/.*/, (ws) => {
    if (new URL(ws.url()).host !== "127.0.0.1:43162") throw new Error("Non-fixture socket refused");
    ws.connectToServer();
  });
  await context.addInitScript(CLERK_SIGNED_OUT);
  await context.addInitScript(PAGE_TRANSLATOR);

  const page = await context.newPage();
  try {
    await play(page, label);
  } catch (error) {
    await page.screenshot({ path: `${out}/${label}-failure.png`, fullPage: true }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

async function play(page, label) {
  page.on("pageerror", (e) => evidence.pageErrors.push(`${label}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") evidence.consoleErrors.push(`${label}: ${m.text().slice(0, 400)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) evidence.badResponses.push(`${label}: ${r.status()} ${r.url()}`);
  });
  await page.clock.setFixedTime(new Date("2026-10-21T12:00:00Z"));
  await page.goto(`${base}/classic`);

  const start = page.getByRole("textbox", { name: "Start year", exact: true });
  await expect(start).toBeEditable();
  const optOut = await page.evaluate(() => ({
    htmlTranslate: document.documentElement.getAttribute("translate"),
    bodyInTranslateMode: document.body.translate,
    googleMeta: document.querySelector('meta[name="google"]')?.getAttribute("content") ?? null,
  }));
  const stats = await page.evaluate(() => window.__translatePage());
  expect(optOut).toEqual({
    htmlTranslate: "no",
    bodyInTranslateMode: false,
    googleMeta: "notranslate",
  });
  evidence.steps.push(`${label}: /classic ready; opt-out ${JSON.stringify(optOut)}`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${label}-1-translated-classic.png` });

  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Take hint", exact: true }).click();
    await page.waitForTimeout(500);
  }
  await start.pressSequentially("1990", { delay: 80 });
  await page.getByRole("textbox", { name: "End year", exact: true }).pressSequentially("2010", {
    delay: 80,
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${label}-2-range-entered.png` });
  evidence.steps.push(`${label}: two hints revealed; range 1990-2010 typed`);

  await page.getByRole("button", { name: "Lock in range", exact: true }).click({ timeout: 5000 });
  const result = page.getByTestId("results-focus-anchor");
  await expect(result).toBeVisible({ timeout: 5000 });
  await expect(result).toContainText("pts");
  const box = await result.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThan(0);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${label}-3-result.png`, fullPage: true });
  evidence.steps.push(`${label}: range locked; result visible (height ${box?.height})`);

  await page.getByRole("combobox", { name: "Select game mode" }).click();
  await page.getByRole("option", { name: "Order" }).click();
  await page.waitForURL("**/order", { timeout: 10000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${label}-4-order.png` });
  evidence.steps.push(`${label}: switched to Order through the Radix mode select`);

  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try Again" })).toHaveCount(0);
  const csp = await page.evaluate(() => window.__cspViolations);
  const translator = await page.evaluate(() => window.__translatorStats());
  expect(translator.rewritten).toBe(0);
  evidence[label] = { optOut, initialStats: stats, translator, csp };
}

let browser;
try {
  await mkdir(out, { recursive: true });
  browser = await chromium.launch({ headless, slowMo: headless ? 0 : 60 });
  await journey(browser, { width: 1440, height: 900 }, "desktop");
  await journey(browser, { width: 390, height: 844 }, "mobile");
  expect(evidence.pageErrors).toEqual([]);
  expect(evidence.consoleErrors).toEqual([]);
  expect(evidence.badResponses).toEqual([]);
  expect(evidence.desktop.csp).toEqual([]);
  expect(evidence.mobile.csp).toEqual([]);
  evidence.result = "PASS";
} catch (error) {
  evidence.result = "FAIL";
  evidence.error = String(error).slice(0, 2000);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await writeFile(`${out}/result.json`, JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
}
