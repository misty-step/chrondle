import { expect, test } from "@playwright/test";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { getLocalDateString } from "../src/lib/time/dailyDate";

test("a pair shares the day's date and favorites survive a reload", async ({ page }) => {
  test.setTimeout(75000);
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) throw new Error("Set NEXT_PUBLIC_CONVEX_URL to the app's puzzle service.");
  const client = new ConvexHttpClient(url);
  const date = getLocalDateString();
  const [classic, order] = await Promise.all([
    client.query(api.puzzles.getPuzzleByDate, { date }),
    client.query(api.orderPuzzles.getOrderPuzzleByDate, { date }),
  ]);
  if (!classic || !order) throw new Error("Daily pair missing");
  await page.setViewportSize({ width: 390, height: 844 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/atlas");
  await expect(page.getByRole("link", { name: "Play Classic" })).toBeVisible();
  await page.goto("/order");
  for (let i = 1; i < order.events.length; i++) {
    const slot = order.events.slice(0, i).filter((e) => e.year < order.events[i].year).length;
    await page.locator(".gap").nth(slot).click();
    await button(i === order.events.length - 1 ? "Finish timeline" : "Next story").click();
  }
  await expect(page.getByText("Perfect Order", { exact: true })).toBeVisible();
  await page.goto("/classic");
  await page.getByRole("radio", { name: classic.targetYear < 0 ? /^BC/ : /^AD/ }).click();
  await page.getByLabel("Year", { exact: true }).fill(String(Math.abs(classic.targetYear)));
  await button("Guess").click();
  await expect(page.getByText("Perfect Pair", { exact: true })).toBeVisible();
  await page.locator(".discovery-note").click();
  await expect(page.locator(".atlas-reading")).toContainText(classic.events[0]);
  await button("Add to favorites").click();
  await expect(button("Remove from favorites")).toBeVisible();
  await page.reload();
  await button("Favorites").click();
  await expect(page.locator(".plates button")).toHaveCount(1);
  await button("Mastery").click();
  await expect(page.locator(".pair-line")).toContainText("1 Perfect Pair");
  await button("Read Classic #" + classic.puzzleNumber).click();
  await expect(page.locator(".atlas-reading")).toContainText(classic.events[0]);
});
