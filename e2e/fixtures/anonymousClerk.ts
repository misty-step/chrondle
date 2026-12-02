/**
 * Anonymous Clerk visitor for local E2E against a Clerk development instance.
 *
 * On a dev instance, a first document request without a dev-browser token is
 * bounced through Clerk's handshake, and verifying that handshake needs the
 * instance's real secret key. Local runs use a placeholder secret, so seed
 * the anonymous dev-browser token Clerk issues to every new visitor instead:
 * the app then renders signed-out, exactly as for a first-time player.
 * Production (pk_live_) keys never handshake for this, so nothing is seeded.
 */
import type { BrowserContext } from "@playwright/test";

function devInstanceFrontendApi(): string | null {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
  if (!key.startsWith("pk_test_")) return null;
  return Buffer.from(key.slice("pk_test_".length), "base64").toString("utf8").replace(/\$$/, "");
}

export async function seedAnonymousClerkVisitor(context: BrowserContext, baseURL: string) {
  const frontendApi = devInstanceFrontendApi();
  if (!frontendApi) return;
  const response = await fetch(`https://${frontendApi}/v1/dev_browser`, { method: "POST" });
  if (!response.ok) throw new Error(`Clerk dev browser request failed: HTTP ${response.status}`);
  const { token } = (await response.json()) as { token: string };
  await context.addCookies([{ name: "__clerk_db_jwt", value: token, url: baseURL }]);
}
