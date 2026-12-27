import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`Classic stays in place through a late print and a clue turn at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/api\/prints\/[a-f0-9]{16}$/, async (route) => {
      await waiting;
      await route.fulfill({ body: "a".repeat(20) });
    });
    await page.route("**/api/prints/" + "a".repeat(20), (route) =>
      route.fulfill({ path: "public/edition.jpg" }),
    );
    await page.goto("/classic");
    const field = page.getByRole("textbox", { name: "Year", exact: true });
    await expect(field).toBeInViewport();
    await page.evaluate(() => document.fonts.ready);
    const before = await field.boundingBox();
    release();
    await expect(page.locator(".year-art[data-print]")).toBeVisible();
    expect(await field.boundingBox()).toEqual(before);

    const origin = await page.evaluate(() => performance.timeOrigin);
    const scroll = await page.evaluate(() => window.scrollY);
    await page.getByRole("button", { name: "Next clue" }).click();
    await expect(page.locator(".clue-tools")).toContainText("2 of 6");
    await expect(page.locator(".year-art[data-print]")).toBeVisible();
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
    expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  });
}

test("guests can play past editions and choose support without a checkout before sign-in", async ({
  page,
}) => {
  await page.goto("/archive");
  await expect(page.locator(".archive-list a").first()).toBeVisible();
  await expect(page.getByText(/Unlock archive/i)).toHaveCount(0);
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { name: "Support Chrondle" })).toBeVisible();
  await expect(page.getByText("$0.99", { exact: true })).toBeVisible();
  await expect(page.getByText("$9.99", { exact: true })).toBeVisible();
  await expect(page.getByText(/Secure payment via Stripe/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Subscribe Annually" })).toBeVisible();
  await page.getByRole("button", { name: "Subscribe Monthly" }).click();
  await expect(page).toHaveURL(/\/sign-in\?redirect_url=\/pricing$/);
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with a passkey" })).toBeVisible();
});
