import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/server";
import { AppHeader } from "@/components/AppHeader";
import { Footer } from "@/components/Footer";
import { AdminTabs } from "./components/AdminTabs";

export const dynamic = "force-dynamic";

/**
 * Admin Dashboard - Event Generation Command Center
 *
 * Access: Restricted to authenticated users with the `admin` role.
 */
export default async function AdminDashboardPage() {
  const session = await getServerSession();

  if (!session) {
    redirect("/sign-in?redirect_url=/admin/dashboard");
  }

  if (!session.user.isAdmin) {
    redirect("/?error=unauthorized");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />

      <main className="flex-1 px-4 py-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8">
            <h1 className="font-heading text-text-primary text-3xl font-bold md:text-4xl">
              Admin Dashboard
            </h1>
            <p className="text-text-secondary mt-2 text-sm">
              Event generation observability and content management
            </p>
          </div>

          <Suspense
            fallback={
              <div className="animate-pulse space-y-4">
                <div className="bg-surface-secondary h-10 w-64 rounded" />
                <div className="bg-surface-secondary h-64 rounded-lg" />
              </div>
            }
          >
            <AdminTabs />
          </Suspense>
        </div>
      </main>

      <Footer />
    </div>
  );
}
