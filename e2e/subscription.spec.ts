import { test, expect } from "@playwright/test";
import {
  checkTestOrigin,
  createPasskeyAccount,
  openArchivePuzzle,
  expectStripeRedirect,
} from "./fixtures/test-utils";

// Keep account details and Stripe session links out of test artifacts.
test.use({ trace: "off", video: "off", screenshot: "off" });

const plans = [
  { plan: "monthly", name: "Subscribe Monthly", price: "$0.99", period: "/month" },
  { plan: "annual", name: "Subscribe Annually", price: "$9.99", period: "/year" },
];

// Keep the existing paywall project and command for the public regression suite.
test.describe("Free play and optional support @paywall", () => {
  test("shows both supporter plans and billing periods", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { name: "Support Chrondle" })).toBeVisible();
    for (const { name, price, period } of plans) {
      await expect(page.getByText(price, { exact: true })).toBeVisible();
      await expect(page.getByText(period, { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name })).toBeEnabled();
    }
    await expect(page.getByText(/save 16%/i)).toBeVisible();
  });

  test("explains free play, Stripe payments and cancellation", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByText(/Every Classic and Order puzzle is free to play/)).toBeVisible();
    await expect(
      page.getByText(/Secure payment via Stripe. Cancel anytime from your account/),
    ).toBeVisible();
  });

  for (const mode of ["Classic", "Order"] as const) {
    test(`guests can play a past ${mode} edition`, async ({ page }) => {
      await openArchivePuzzle(page, mode);
    });
  }

  for (const { name, plan } of plans) {
    test(`${plan} support takes guests to passwordless sign-in before checkout`, async ({
      page,
    }) => {
      let checkoutRequested = false;
      await page.route("**/api/stripe/checkout", (route) => {
        checkoutRequested = true;
        return route.abort();
      });
      await page.goto("/pricing");
      await page.getByRole("button", { name }).click();
      await expect(page).toHaveURL("/sign-in?redirect_url=/pricing");
      await expect(page.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Sign in with a passkey" })).toBeVisible();
      expect(checkoutRequested).toBe(false);
    });
  }

  test("checkout and billing require a signed-in account", async ({ request }) => {
    const checkout = await request.post("/api/stripe/checkout", { data: { plan: "monthly" } });
    expect(checkout.status()).toBe(401);
    const portal = await request.post("/api/stripe/portal");
    expect(portal.status()).toBe(401);
  });
});

test.describe("Isolated billing checks", () => {
  test.skip(!process.env.TEST_ISOLATED_ORIGIN, "Requires a disposable Better Auth deployment");
  test.beforeEach(({ baseURL }) => checkTestOrigin(baseURL));

  test.describe("New passkey account", () => {
    test.beforeEach(async ({ page }) => {
      await createPasskeyAccount(page);
    });

    test("signing back in with the passkey returns to pricing @authenticated", async ({ page }) => {
      await page.goto("/settings");
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page.getByRole("link", { name: "Sign in to your account" })).toBeVisible();
      await page.goto("/pricing");
      await page.getByRole("button", { name: "Subscribe Monthly" }).click();
      await page.getByRole("button", { name: "Sign in with a passkey" }).click();
      await expect(page).toHaveURL("/pricing");
      await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
    });

    test("a free account can play past puzzles @authenticated", async ({ page }) => {
      await page.goto("/settings");
      await expect(page.getByText("No subscription", { exact: true })).toBeVisible();
      await openArchivePuzzle(page, "Classic");
    });

    test("checkout failure allows retry and leaves play available @authenticated", async ({
      page,
    }) => {
      await page.route("**/api/stripe/checkout", (route) =>
        route.fulfill({ status: 500, json: { error: "Could not start test checkout" } }),
      );
      const monthly = page.getByRole("button", { name: "Subscribe Monthly" });
      await monthly.click();
      await expect(page.getByRole("main").getByRole("alert")).toHaveText(
        "Could not start test checkout",
      );
      await expect(monthly).toBeEnabled();
      await expect(page.getByRole("button", { name: "Subscribe Annually" })).toBeEnabled();
      await openArchivePuzzle(page, "Order");
    });

    test.describe("Stripe Checkout @checkout", () => {
      test.skip(process.env.TEST_STRIPE_SANDBOX !== "1", "Requires Stripe test mode on the Worker");
      for (const { name, plan } of plans) {
        test(`${plan} support redirects to Stripe test checkout`, async ({ page }) => {
          await expectStripeRedirect(page, name, plan);
        });
      }
    });
  });

  test.describe("Active test supporter @authenticated", () => {
    test.skip(
      !process.env.TEST_SUPPORTER_STATE,
      "Requires a test supporter's Playwright storage state",
    );
    test.use({ storageState: process.env.TEST_SUPPORTER_STATE });
    test.beforeEach(async ({ page }) => {
      await page.goto("/settings");
      await expect(page.getByText(/^(Monthly|Annual) Supporter$/)).toBeVisible();
      await expect(page.getByText("Active", { exact: true })).toBeVisible();
    });

    test("supporters can still play past editions", async ({ page }) => {
      await openArchivePuzzle(page, "Classic");
    });

    test("account settings redirects to the Stripe billing portal", async ({ page }) => {
      test.skip(process.env.TEST_STRIPE_SANDBOX !== "1", "Requires Stripe test mode on the Worker");
      await expectStripeRedirect(page, "Manage Subscription");
    });
  });
});
