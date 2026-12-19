import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/server";
import { AppHeader } from "@/components/AppHeader";
import { Footer } from "@/components/Footer";
import { LayoutContainer } from "@/components/LayoutContainer";
import { AccountSecurityCard } from "@/components/settings/AccountSecurityCard";
import { SubscriptionCard } from "@/components/settings/SubscriptionCard";
import { api, requireConvexClient } from "@/lib/convexServer";
import { authenticateConvexClient } from "@/lib/convexAuth";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getServerSession();

  if (!session) {
    redirect("/sign-in?redirect_url=/settings");
  }

  let hasStripeCustomer = false;
  let initialPlan: "monthly" | "annual" | null = null;
  let initialStatus: "active" | "trialing" | "canceled" | "past_due" | null = null;
  let initialEndDate: number | null = null;

  try {
    const convex = requireConvexClient();
    await authenticateConvexClient(convex);
    const user = await convex.query(api.users.getCurrentUser, {});
    hasStripeCustomer = !!user?.stripeCustomerId;
    initialPlan = user?.subscriptionPlan ?? null;
    initialStatus = user?.subscriptionStatus ?? null;
    initialEndDate = user?.subscriptionEndDate ?? null;
  } catch (error) {
    logger.error("[Settings] Failed to load subscription data:", error);
  }

  return (
    <div className="bg-background flex min-h-dvh flex-col">
      <AppHeader />

      <main className="flex-1 py-10 sm:py-12">
        <LayoutContainer className="max-w-3xl">
          <div className="mb-8">
            <h1 className="font-heading text-foreground text-3xl font-bold sm:text-4xl">
              Settings
            </h1>
            <p className="text-muted-foreground mt-2 text-sm sm:text-base">
              Manage your sign-in passkeys, account, and subscription details.
            </p>
          </div>

          <div className="space-y-6">
            <AccountSecurityCard
              displayEmail={session.user.displayEmail}
              emailVerified={session.user.emailVerified}
              isAdmin={session.user.isAdmin}
            />

            <SubscriptionCard
              hasStripeCustomer={hasStripeCustomer}
              initialPlan={initialPlan}
              initialStatus={initialStatus}
              initialEndDate={initialEndDate}
            />
          </div>
        </LayoutContainer>
      </main>

      <Footer />
    </div>
  );
}
