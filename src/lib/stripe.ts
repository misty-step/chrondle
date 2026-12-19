import Stripe from "stripe";

let _stripe: Stripe | null = null;

/**
 * Get the Stripe client singleton.
 * Lazy-initialized to allow builds without STRIPE_SECRET_KEY.
 */
export function getStripe(): Stripe {
  if (!_stripe) {
    // CRITICAL: Trim to prevent signature verification failures from trailing whitespace
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    if (!key) {
      throw new Error("STRIPE_SECRET_KEY is not configured. Add it to your environment variables.");
    }
    _stripe = new Stripe(key, {
      apiVersion: "2026-02-25.clover",
      typescript: true,
      httpClient: Stripe.createFetchHttpClient(),
    });
  }
  return _stripe;
}

export type PricePlan = "monthly" | "annual";

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function isStripeCheckoutConfigured(plan: PricePlan): boolean {
  const envKey = plan === "monthly" ? "STRIPE_PRICE_MONTHLY" : "STRIPE_PRICE_ANNUAL";
  return isStripeConfigured() && Boolean(process.env[envKey]?.trim());
}

/**
 * Get validated price ID from environment.
 * Throws if price ID is not configured (fail fast on misconfiguration).
 */
export function getPriceId(plan: PricePlan): string {
  const envKey = plan === "monthly" ? "STRIPE_PRICE_MONTHLY" : "STRIPE_PRICE_ANNUAL";
  const priceId = process.env[envKey]?.trim();
  if (!priceId) {
    throw new Error(`${envKey} is not configured. Add it to your environment variables.`);
  }
  return priceId;
}

/**
 * Get the app origin from request headers.
 * Falls back to NEXT_PUBLIC_APP_URL or localhost.
 */
export function getAppOrigin(req: Request): string {
  return req.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}
