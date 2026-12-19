import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { Footer } from "@/components/Footer";
import { PasswordlessSignIn } from "@/components/auth/PasswordlessSignIn";
import { getServerSession } from "@/lib/auth/server";
import { sanitizeRedirectUrl } from "@/lib/auth/shared";

export const dynamic = "force-dynamic";

interface SignInPageProps {
  searchParams: Promise<{ redirect_url?: string; error?: string }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;
  const target = sanitizeRedirectUrl(params.redirect_url, "/");
  const session = await getServerSession();

  if (session) {
    redirect(target);
  }

  return (
    <div className="bg-background flex min-h-dvh flex-col">
      <AppHeader />
      <main className="flex flex-1 items-center justify-center">
        <PasswordlessSignIn redirectUrl={target} initialError={params.error} mode="sign-in" />
      </main>
      <Footer />
    </div>
  );
}
