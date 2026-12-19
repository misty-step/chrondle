import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { api, requireConvexClient } from "@/lib/convexServer";
import { authenticateConvexClient } from "@/lib/convexAuth";
import { getStripe, getAppOrigin, isStripeConfigured } from "@/lib/stripe";
import { logger } from "@/lib/logger";

/**
 * POST /api/stripe/portal
 *
 * Creates a Stripe Customer Portal session for subscription management.
 * Preserves existing `stripeCustomerId` across passwordless account migration.
 */
export async function POST(req: NextRequest) {
  try {
    const authSession = await getServerSession(req.headers);
    if (!authSession) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { user } = authSession;

    const convex = requireConvexClient();
    await authenticateConvexClient(convex, req.headers);
    const dbUser = await convex.query(api.users.getCurrentUser, {});

    if (!dbUser?.stripeCustomerId) {
      logger.warn(`[portal] User ${user.id} tried to access portal without Stripe customer ID`);
      return NextResponse.json({ error: "No subscription found" }, { status: 404 });
    }

    if (!isStripeConfigured()) {
      return NextResponse.json(
        {
          error: "Billing management isn’t enabled in this preview environment.",
          code: "stripe_unconfigured",
        },
        { status: 503 },
      );
    }

    const origin = getAppOrigin(req);
    const session = await getStripe().billingPortal.sessions.create({
      customer: dbUser.stripeCustomerId,
      return_url: `${origin}/settings`,
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    logger.error("[portal] Failed to create portal session:", error);
    return NextResponse.json({ error: "Failed to create portal session" }, { status: 500 });
  }
}
