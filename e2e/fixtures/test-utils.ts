import { expect, type Page } from "@playwright/test";

export async function openArchivePuzzle(page: Page, mode: "Classic" | "Order") {
  const classic = mode === "Classic";
  await page.goto(classic ? "/archive" : "/archive/order");
  const edition = page.locator(".archive-list a").first();
  await expect(edition).toHaveAttribute(
    "href",
    classic ? /^\/archive\/puzzle\/\d+$/ : /^\/archive\/order\/\d+$/,
  );
  await expect(page.getByText(/unlock archive/i)).toHaveCount(0);
  await edition.click();
  await expect(page.getByRole("navigation", { name: "Archive puzzles" })).toBeVisible();
  if (classic) {
    await expect(page.getByRole("textbox", { name: "Year", exact: true })).toBeEditable();
  } else {
    await expect(
      page.getByRole("region", { name: "Timeline" }).getByRole("button").first(),
    ).toBeEnabled();
  }
}

// The configured staging and preview Workers share production AUTH_DB.
// Require explicit opt-in to a separate disposable deployment for account creation.
export function checkTestOrigin(baseURL: string | undefined) {
  if (!baseURL) throw new Error("Missing Playwright base URL");
  const target = new URL(baseURL);
  expect(target.origin).toBe(process.env.TEST_ISOLATED_ORIGIN);
  if (target.hostname === "localhost") return;
  expect(target.protocol).toBe("https:");
  expect(
    target.hostname.replace(/\.$/, ""),
    "Refusing to use a shared sign-in database",
  ).not.toMatch(/(^|\.)chrondle\.app$|^chrondle(-preview)?\.mistystep\.io$|^chrondle-staging\./);
}

export async function createPasskeyAccount(page: Page) {
  await page.context().credentials.install();
  const signIn = "/sign-in?redirect_url=/pricing";
  await page.goto(signIn);
  await expect(page).toHaveURL(signIn);
  await page.getByRole("button", { name: /Start with a passkey/ }).click();
  await expect(page).toHaveURL("/pricing");
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
}

// Exercise the application's real session endpoint. Stop at the outgoing
// navigation so the browser never loads payment forms or private invoices.
export async function expectStripeRedirect(page: Page, button: string, plan?: string) {
  const endpoint = plan ? "/api/stripe/checkout" : "/api/stripe/portal";
  const destination = plan
    ? /^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_/
    : /^https:\/\/billing\.stripe\.com\/p\/session\//;
  let redirected = false;
  await page.route(/^https:\/\/(checkout|billing)\.stripe\.com\//, (route) => {
    const request = route.request();
    redirected = request.isNavigationRequest() && destination.test(request.url());
    return route.abort();
  });
  const [response] = await Promise.all([
    page.waitForResponse(endpoint),
    page.getByRole("button", { name: button }).click(),
  ]);
  expect(response.status()).toBe(200);
  expect(response.request().method()).toBe("POST");
  if (plan) expect(response.request().postDataJSON()).toEqual({ plan });
  await expect.poll(() => redirected, "Expected a Stripe redirect").toBe(true);
}
