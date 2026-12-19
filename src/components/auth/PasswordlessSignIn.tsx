"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle,
  EnvelopeSimple,
  Fingerprint,
  Key,
  WarningCircle,
} from "@/components/kit/icons";
import {
  createAccountWithPasskey,
  sendSignInLink,
  signInWithPasskey,
  useAppAuth,
} from "@/lib/auth/client";
import { sanitizeRedirectUrl } from "@/lib/auth/shared";
import { playSound } from "@/lib/sound/soundEngine";

interface PasswordlessSignInProps {
  redirectUrl?: string;
  initialError?: string;
  mode?: "sign-in" | "sign-up";
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function describeInitialError(code?: string): string {
  if (!code) return "";
  if (code === "link_expired" || code === "INVALID_TOKEN" || code === "EXPIRED_TOKEN") {
    return "That sign-in link has expired or was already used. Request a fresh link below.";
  }
  return "Sign-in didn’t complete. Request a fresh email link or try your passkey again.";
}

export function PasswordlessSignIn({
  redirectUrl,
  initialError,
  mode = "sign-in",
}: PasswordlessSignInProps) {
  const router = useRouter();
  const { isLoaded, isSignedIn, refetch } = useAppAuth();
  const targetUrl = sanitizeRedirectUrl(redirectUrl, "/");

  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState<"email" | "passkey-in" | "passkey-new" | null>(null);
  const [error, setError] = useState(() => describeInitialError(initialError));
  const [passkeySupported, setPasskeySupported] = useState(true);

  useEffect(() => {
    setPasskeySupported(
      typeof window !== "undefined" && typeof window.PublicKeyCredential !== "undefined",
    );
  }, []);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      router.replace(targetUrl);
    }
  }, [isLoaded, isSignedIn, router, targetUrl]);

  async function handleEmailSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Enter your email address to receive a sign-in link.");
      return;
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      setError("Enter a valid email address, like you@example.com.");
      return;
    }

    setBusy("email");
    setError("");
    try {
      await sendSignInLink(trimmed, targetUrl);
      playSound("deal");
      setSentTo(trimmed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn’t send the sign-in link. Check the address and try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function handlePasskeySignIn() {
    setBusy("passkey-in");
    setError("");
    try {
      await signInWithPasskey();
      await refetch();
      playSound("success");
      router.replace(targetUrl);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "That passkey didn’t sign you in. Try again, or use an email sign-in link.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function handlePasskeyCreate() {
    setBusy("passkey-new");
    setError("");
    try {
      await createAccountWithPasskey("Chrondle");
      await refetch();
      playSound("success");
      router.replace(targetUrl);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "This device didn’t create a passkey. Try again, or use an email sign-in link.",
      );
    } finally {
      setBusy(null);
    }
  }

  const headingLead = mode === "sign-up" ? "Save " : "Sign in to ";
  const headingAccent = mode === "sign-up" ? "your progress" : "your edition";

  return (
    <section
      className="mx-auto w-full max-w-4xl px-4 py-5 sm:px-6 sm:py-12 md:py-16"
      aria-labelledby="auth-heading"
    >
      <div className="grid items-start gap-5 md:grid-cols-[1.05fr_1fr] md:gap-x-12 md:gap-y-5">
        <div className="space-y-2.5 md:col-start-1 md:row-start-1 md:space-y-4 md:pt-2">
          <h1
            id="auth-heading"
            className="font-display text-foreground text-4xl leading-[0.98] tracking-tight sm:text-5xl md:text-6xl"
          >
            {headingLead}
            <em className="text-[var(--mb-accent-text)] italic">{headingAccent}</em>
          </h1>

          <p className="text-muted-foreground max-w-md text-sm leading-relaxed sm:text-base">
            Sync your streak, archive, Atlas keepsakes, and supporter plan — no password needed.
          </p>
        </div>

        <div className="border-outline-default bg-surface-elevated rounded-xl border p-5 shadow-sm sm:p-7 md:col-start-2 md:row-span-2 md:row-start-1">
          {error && (
            <div
              role="alert"
              className="border-feedback-error/40 bg-feedback-error/10 text-feedback-error mb-5 flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm leading-snug"
            >
              <WarningCircle className="mt-0.5 h-4 w-4 shrink-0" weight="bold" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {sentTo ? (
            <div
              role="status"
              aria-live="polite"
              className="border-outline-default bg-surface-inset rounded-lg border p-5"
            >
              <div className="flex items-start gap-3">
                <CheckCircle
                  className="text-feedback-success mt-0.5 h-5 w-5 shrink-0"
                  weight="bold"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-1.5">
                  <h2 className="text-foreground text-base font-semibold">Check your inbox</h2>
                  <p className="text-muted-foreground text-sm leading-relaxed break-words">
                    We sent a one-tap sign-in link to{" "}
                    <strong className="text-foreground font-medium">{sentTo}</strong>. It works once
                    and expires in ten minutes.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setBusy("email");
                    setError("");
                    void sendSignInLink(sentTo, targetUrl)
                      .catch((err) => {
                        setError(
                          err instanceof Error
                            ? err.message
                            : "Couldn’t resend the sign-in link right now.",
                        );
                      })
                      .finally(() => setBusy(null));
                  }}
                  className="border-outline-default bg-background text-foreground hover:bg-surface-elevated inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-sm font-medium transition active:translate-y-px disabled:opacity-50"
                >
                  {busy === "email" ? "Sending…" : "Send another link"}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setSentTo(null);
                    setError("");
                  }}
                  className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center px-3 text-sm underline underline-offset-4"
                >
                  Use a different email
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="text-muted-foreground block font-mono text-xs font-medium tracking-wider uppercase"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email webauthn"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  disabled={busy !== null}
                  className="border-outline-default bg-background text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-ring min-h-12 w-full rounded-lg border px-3.5 py-2.5 text-base shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)] focus-visible:ring-2 focus-visible:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="bg-foreground text-background focus-visible:ring-ring focus-visible:ring-offset-background inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-medium shadow-xs transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:translate-y-px disabled:opacity-60 sm:text-base"
              >
                <EnvelopeSimple className="h-5 w-5 shrink-0" weight="bold" aria-hidden="true" />
                <span>
                  {busy === "email" ? "Sending sign-in link…" : "Email me a sign-in link"}
                </span>
              </button>
            </form>
          )}

          <div className="my-5 flex items-center gap-3" aria-hidden="true">
            <div className="border-outline-default flex-1 border-t" />
            <span className="text-muted-foreground font-mono text-xs tracking-wider uppercase">
              or
            </span>
            <div className="border-outline-default flex-1 border-t" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy !== null || !passkeySupported}
              onClick={handlePasskeySignIn}
              className="border-outline-default bg-background text-foreground hover:bg-surface-inset focus-visible:ring-ring focus-visible:ring-offset-background inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border px-5 text-sm font-medium transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:translate-y-px disabled:opacity-50 sm:text-base"
            >
              <Fingerprint className="h-5 w-5 shrink-0" weight="bold" aria-hidden="true" />
              <span>
                {busy === "passkey-in" ? "Waiting for passkey…" : "Sign in with a passkey"}
              </span>
            </button>

            {passkeySupported ? (
              <div className="space-y-1">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handlePasskeyCreate}
                  className="text-muted-foreground hover:text-foreground inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-4 text-sm transition-colors disabled:opacity-50"
                >
                  <Key className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {busy === "passkey-new"
                      ? "Creating passkey…"
                      : "New to Chrondle? Start with a passkey"}
                  </span>
                </button>
                <p className="text-muted-foreground text-center text-xs">
                  New accounts only — returning players should enter their email above.
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground text-center text-xs">
                Passkeys aren’t supported in this browser — use an email sign-in link above.
              </p>
            )}
          </div>
        </div>

        <div className="border-outline-default space-y-3 border-t pt-4 md:col-start-1 md:row-start-2">
          <p className="text-muted-foreground max-w-md text-sm leading-relaxed">
            <strong className="text-foreground font-medium">Returning player?</strong> Enter the
            same email address you used before and your history, keepsakes, and subscription stay
            right where you left them.
          </p>

          <p className="text-muted-foreground flex items-center gap-1 text-sm">
            <span>Prefer to play first?</span>
            <Link
              href="/classic"
              className="text-foreground inline-flex min-h-11 items-center px-1.5 font-medium underline underline-offset-4 hover:text-[var(--mb-accent-text)]"
            >
              Continue as a guest
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
