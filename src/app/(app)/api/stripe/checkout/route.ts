import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getServerSession } from "@/lib/auth/server";
import { requireConvexClient, api } from "@/lib/convexServer";
import { authenticateConvexClient } from "@/lib/convexAuth";
import {
  getStripe,
  getPriceId,
  isStripeCheckoutConfigured,
  PricePlan,
  getAppOrigin,
} from "@/lib/stripe";
import { logger } from "@/lib/logger";

/**
 * POST /api/stripe/checkout
 *
 * Creates a Stripe Checkout Session for subscription purchase.
 * Requires authenticated Better Auth session. Returns checkout URL for redirect.
 */
export async function POST(req: NextRequest) {
  try {
    const authSession = await getServerSession(req.headers);
    if (!authSession) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { user } = authSession;

    const body = await req.json();
    const plan = body.plan as PricePlan;

    if (!plan || !["monthly", "annual"].includes(plan)) {
      return NextResponse.json(
        { error: "Invalid plan. Must be 'monthly' or 'annual'" },
        { status: 400 },
      );
    }

    const origin = getAppOrigin(req);
    const successUrl = `${origin}/archive?checkout=success`;
    const cancelUrl = `${origin}/pricing`;

    // Check existing Convex account (ensuring continuity-bridged customer & trial preservation)
    let trialEnd: number | undefined;
    let existingStripeCustomerId: string | undefined;
    try {
      const convex = requireConvexClient();
      await authenticateConvexClient(convex, req.headers);
      let dbUser = await convex.query(api.users.getCurrentUser, {});
      if (!dbUser) {
        dbUser = await convex.mutation(api.users.getOrCreateCurrentUser, {});
      }
      if (dbUser?.stripeCustomerId) {
        existingStripeCustomerId = dbUser.stripeCustomerId;
      }
      if (dbUser?.trialEndsAt && dbUser.trialEndsAt > Date.now()) {
        trialEnd = Math.floor(dbUser.trialEndsAt / 1000);
        logger.info(
          `[checkout] User ${user.id} has trial ending at ${new Date(dbUser.trialEndsAt).toISOString()}`,
        );
      }
    } catch (err) {
      logger.warn(
        "[checkout] Failed to inspect user record, proceeding with session identity:",
        err,
      );
    }

    if (!isStripeCheckoutConfigured(plan)) {
      logger.warn(
        `[checkout] Stripe billing is not configured in this environment (user ${user.id}, plan ${plan})`,
      );
      return NextResponse.json(
        {
          error:
            "Subscription checkout isn’t enabled in this preview environment. Your account is signed in and ready for billing on the live site.",
          code: "stripe_unconfigured",
        },
        { status: 503 },
      );
    }

    const priceId = getPriceId(plan);

    const subscriptionData: Stripe.Checkout.SessionCreateParams["subscription_data"] = {
      metadata: {
        authSubject: user.id,
        plan,
      },
    };
    if (trialEnd) {
      subscriptionData.trial_end = trialEnd;
    }

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      // Link session to Better Auth subject for webhook processing
      client_reference_id: user.id,
      success_url: successUrl,
      cancel_url: cancelUrl,
      allow_promotion_codes: false,
      subscription_data: subscriptionData,
    };

    if (existingStripeCustomerId) {
      sessionParams.customer = existingStripeCustomerId;
    } else if (user.displayEmail) {
      sessionParams.customer_email = user.displayEmail;
    }

    const session = await getStripe().checkout.sessions.create(sessionParams);

    logger.info(
      `[checkout] Created session for user ${user.id}, plan: ${plan}${trialEnd ? `, trial_end: ${trialEnd}` : ""}`,
    );

    return NextResponse.json({ url: session.url });
  } catch (error) {
    logger.error("[checkout] Failed to create session:", error);
    return NextResponse.json({ error: "Failed to create checkout session" }, { status: 500 });
  }
}
