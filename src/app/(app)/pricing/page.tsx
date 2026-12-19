"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAppAuth } from "@/lib/auth/client";
import { AppHeader } from "@/components/AppHeader";
import { Footer } from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/kit/Card";
import { Check, Archive, Sparkle, WarningCircle } from "@/components/kit/icons";
import { logger } from "@/lib/logger";

type Plan = "monthly" | "annual";

export default function PricingPage() {
  const router = useRouter();
  const { isSignedIn } = useAppAuth();
  const [loading, setLoading] = useState<Plan | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const handleSubscribe = async (plan: Plan) => {
    // If not signed in, redirect to sign-in
    if (!isSignedIn) {
      router.push(`/sign-in?redirect_url=/pricing`);
      return;
    }

    setLoading(plan);
    setCheckoutError(null);

    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });

      // Handle non-JSON and error responses
      let data: { url?: string; error?: string } | null = null;
      try {
        data = await response.json();
      } catch {
        // Non-JSON response
      }

      if (!response.ok) {
        logger.error("Checkout session request failed:", response.status, data);
        setCheckoutError(
          data?.error || "Couldn’t start checkout right now. Please try again in a moment.",
        );
        setLoading(null);
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        logger.error("Failed to create checkout session:", data?.error);
        setCheckoutError(
          data?.error || "Couldn’t open the checkout page. Please try again in a moment.",
        );
        setLoading(null);
      }
    } catch (error) {
      logger.error("Checkout error:", error);
      setCheckoutError("Couldn’t reach checkout right now. Check your connection and try again.");
      setLoading(null);
    }
  };

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <AppHeader currentStreak={0} />

      <main className="mx-auto w-full max-w-3xl flex-grow px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-10 text-center">
          <h1 className="font-heading text-foreground mb-3 text-3xl font-bold sm:text-4xl">
            Support Chrondle
          </h1>
          <p className="text-muted-foreground mx-auto max-w-lg text-lg">
            Every Classic and Order puzzle is free to play. Subscribing helps fund new modes, event
            generation, and long-term maintenance.
          </p>
        </div>

        {checkoutError && (
          <div
            role="alert"
            className="border-feedback-error/40 bg-feedback-error/10 text-feedback-error mb-6 flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm leading-relaxed"
          >
            <WarningCircle className="mt-0.5 h-4 w-4 shrink-0" weight="bold" aria-hidden="true" />
            <span>{checkoutError}</span>
          </div>
        )}

        {/* Pricing Cards */}
        <div className="mb-10 grid gap-6 sm:grid-cols-2">
          {/* Monthly Plan */}
          <Card className="relative flex flex-col">
            <CardHeader>
              <CardTitle className="text-xl">Monthly</CardTitle>
              <CardDescription>Flexible month-to-month access</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-grow flex-col">
              <div className="mb-6">
                <span className="text-foreground text-4xl font-bold">$0.99</span>
                <span className="text-muted-foreground">/month</span>
              </div>
              <ul className="text-foreground/80 mb-6 flex-grow space-y-3 text-sm">
                <li className="flex items-start gap-2">
                  <Check className="text-primary mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>Help fund daily puzzle generation</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="text-primary mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>Support ongoing mode and archive improvements</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="text-primary mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>Cancel anytime</span>
                </li>
              </ul>
              <button
                type="button"
                onClick={() => handleSubscribe("monthly")}
                disabled={loading !== null}
                className="border-outline-default bg-background text-foreground hover:bg-surface-inset focus-visible:ring-ring inline-flex min-h-11 w-full items-center justify-center rounded-full border px-5 text-sm font-medium transition focus-visible:ring-2 focus-visible:outline-none active:translate-y-px disabled:opacity-50"
              >
                {loading === "monthly" ? "Loading…" : "Subscribe Monthly"}
              </button>
            </CardContent>
          </Card>

          {/* Annual Plan */}
          <Card className="border-foreground/50 relative flex flex-col border-2">
            <div className="bg-foreground text-background absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-xs font-bold tracking-wider uppercase">
              Save 16%
            </div>
            <CardHeader>
              <CardTitle className="text-xl">Annual</CardTitle>
              <CardDescription>Best value for history buffs</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-grow flex-col">
              <div className="mb-6">
                <span className="text-foreground text-4xl font-bold">$9.99</span>
                <span className="text-muted-foreground">/year</span>
                <div className="text-muted-foreground mt-1 text-sm">~$0.83/month</div>
              </div>
              <ul className="text-foreground/80 mb-6 flex-grow space-y-3 text-sm">
                <li className="flex items-start gap-2">
                  <Check className="text-primary mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>Help keep every mode free to play</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="text-primary mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>Support historical event expansion and QA</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="text-primary mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>One payment, full year</span>
                </li>
                <li className="flex items-start gap-2">
                  <Sparkle className="text-primary mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>Support independent development</span>
                </li>
              </ul>
              <button
                type="button"
                onClick={() => handleSubscribe("annual")}
                disabled={loading !== null}
                className="bg-foreground text-background focus-visible:ring-ring inline-flex min-h-11 w-full items-center justify-center rounded-full px-5 text-sm font-medium shadow-xs transition hover:opacity-90 focus-visible:ring-2 focus-visible:outline-none active:translate-y-px disabled:opacity-50"
              >
                {loading === "annual" ? "Loading…" : "Subscribe Annually"}
              </button>
            </CardContent>
          </Card>
        </div>

        {/* Value Props */}
        <div className="border-outline-default bg-surface-elevated rounded-xl border p-6">
          <h2 className="text-foreground mb-4 flex items-center gap-2 text-lg font-semibold">
            <Archive className="h-5 w-5" />
            What You&apos;re Supporting
          </h2>
          <ul className="text-foreground/80 grid gap-2 text-sm sm:grid-cols-2">
            <li>150+ unique historical puzzles</li>
            <li>Events spanning 5000+ years</li>
            <li>Classic mode: guess the year</li>
            <li>Order mode: arrange events chronologically</li>
            <li>New puzzles added daily</li>
          </ul>
        </div>

        {/* FAQ-like note */}
        <p className="text-muted-foreground mt-8 text-center text-sm">
          Every puzzle is free to play. Secure payment via Stripe. Cancel anytime from your account
          if you want to stop supporting the project.
        </p>
      </main>

      <Footer />
    </div>
  );
}
