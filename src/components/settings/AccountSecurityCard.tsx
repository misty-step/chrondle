"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/kit/Card";
import { Button } from "@/components/ui/button";
import {
  CheckCircle,
  EnvelopeSimple,
  Fingerprint,
  Key,
  SignOut,
  Trash,
  WarningCircle,
} from "@/components/kit/icons";
import {
  addPasskeyToAccount,
  deleteUserPasskey,
  listUserPasskeys,
  requestLinkEmail,
  signOutAccount,
  type UserPasskeyRecord,
} from "@/lib/auth/client";
import { playSound } from "@/lib/sound/soundEngine";

interface AccountSecurityCardProps {
  displayEmail: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
}

function formatCreatedDate(value?: string | Date | null): string {
  if (!value) return "Added recently";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Added recently";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function AccountSecurityCard({
  displayEmail,
  emailVerified,
  isAdmin,
}: AccountSecurityCardProps) {
  const router = useRouter();
  const [passkeys, setPasskeys] = useState<UserPasskeyRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [deviceName, setDeviceName] = useState("");
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [linkEmail, setLinkEmail] = useState("");
  const [linkingEmail, setLinkingEmail] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passkeySupported, setPasskeySupported] = useState(true);

  const loadPasskeys = useCallback(async () => {
    setLoadingList(true);
    try {
      const items = await listUserPasskeys();
      setPasskeys(items);
    } catch {
      // Non-fatal: keep empty list with retry option on action
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    setPasskeySupported(
      typeof window !== "undefined" && typeof window.PublicKeyCredential !== "undefined",
    );
    void loadPasskeys();
  }, [loadPasskeys]);

  async function handleAddPasskey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdding(true);
    setError(null);
    setNotice(null);
    try {
      const label = deviceName.trim() || "This device";
      await addPasskeyToAccount(label);
      setDeviceName("");
      setNotice(`Passkey "${label}" added. Next time you can sign in with one tap.`);
      playSound("success");
      await loadPasskeys();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn’t add a passkey on this device. Try again shortly.",
      );
    } finally {
      setAdding(false);
    }
  }

  async function handleDeletePasskey(id: string) {
    setDeletingId(id);
    setError(null);
    setNotice(null);
    try {
      await deleteUserPasskey(id);
      setPasskeys((prev) => prev.filter((item) => item.id !== id));
      setNotice("Passkey removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t remove that passkey.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSignOut(destination = "/") {
    setSigningOut(true);
    try {
      await signOutAccount();
      router.replace(destination);
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  async function handleLinkEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = linkEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid email address, like you@example.com.");
      return;
    }
    setLinkingEmail(true);
    setError(null);
    setNotice(null);
    try {
      await requestLinkEmail(trimmed, "/settings");
      setLinkSentTo(trimmed);
      setLinkEmail("");
      setNotice(
        `We sent a confirmation link to ${trimmed}. Open it to connect this address to your account.`,
      );
      playSound("deal");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn’t send a verification link to that address. Try again shortly.",
      );
    } finally {
      setLinkingEmail(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account &amp; Passkeys</CardTitle>
        <CardDescription>Passwordless sign-in via email links and device passkeys.</CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="border-outline-default flex flex-wrap items-center justify-between gap-4 border-b pb-5">
          <div className="min-w-0 space-y-1">
            <div className="text-muted-foreground font-mono text-xs font-medium tracking-wider uppercase">
              Signed in as
            </div>
            <div className="text-foreground text-base font-medium break-words">
              {displayEmail ?? "Passkey-only account"}
            </div>
            <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
              {displayEmail && emailVerified && (
                <span className="text-feedback-success inline-flex items-center gap-1">
                  <CheckCircle className="h-3.5 w-3.5" weight="bold" aria-hidden="true" />
                  Verified email
                </span>
              )}
              {isAdmin && (
                <span className="border-outline-default bg-surface-inset text-foreground rounded-full border px-2 py-0.5 font-mono text-[11px] uppercase">
                  Admin
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleSignOut("/")}
            disabled={signingOut}
            className="border-outline-default bg-background text-foreground hover:bg-surface-inset focus-visible:ring-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 text-sm font-medium transition focus-visible:ring-2 focus-visible:outline-none active:translate-y-px disabled:opacity-50"
          >
            <SignOut className="h-4 w-4" aria-hidden="true" />
            <span>{signingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>

        {!displayEmail && (
          <div className="border-outline-default bg-surface-inset space-y-3 rounded-lg border p-4">
            <div className="space-y-1">
              <h3 className="text-foreground flex items-center gap-2 text-sm font-semibold">
                <EnvelopeSimple className="h-4 w-4" weight="bold" aria-hidden="true" />
                <span>Add an email address</span>
              </h3>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Attach a verified email to recover your account across devices or reconnect an
                earlier Chrondle profile.
              </p>
            </div>

            {linkSentTo ? (
              <p className="text-foreground text-xs leading-relaxed">
                Confirmation link sent to <strong>{linkSentTo}</strong>. Open it from your inbox to
                finish linking your address.
              </p>
            ) : (
              <form
                onSubmit={handleLinkEmail}
                noValidate
                className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
              >
                <label htmlFor="link-account-email" className="sr-only">
                  Email address to link
                </label>
                <input
                  id="link-account-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={linkEmail}
                  onChange={(event) => setLinkEmail(event.target.value)}
                  placeholder="you@example.com"
                  disabled={linkingEmail}
                  className="border-outline-default bg-background text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-ring min-h-11 flex-1 rounded-lg border px-3.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
                />
                <button
                  type="submit"
                  disabled={linkingEmail}
                  className="border-outline-default bg-background text-foreground hover:bg-surface-elevated focus-visible:ring-ring inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border px-4 text-sm font-medium transition focus-visible:ring-2 focus-visible:outline-none active:translate-y-px disabled:opacity-50"
                >
                  {linkingEmail ? "Sending…" : "Send verification link"}
                </button>
              </form>
            )}

            <p className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 text-xs">
              <span>Already have an account under an email?</span>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => handleSignOut("/sign-in")}
                className="text-foreground inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-[var(--mb-accent-text)]"
              >
                Sign in with that email
              </button>
            </p>
          </div>
        )}

        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-foreground flex items-center gap-2 text-base font-semibold">
              <Fingerprint className="h-5 w-5" weight="bold" aria-hidden="true" />
              <span>Device passkeys</span>
            </h3>
            <p className="text-muted-foreground text-sm">
              Add a passkey to sign in with Touch ID, Face ID, or your device lock screen without
              waiting for an email.
            </p>
          </div>

          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="border-feedback-success/40 bg-feedback-success/10 text-feedback-success flex items-start gap-2 rounded-md border px-3.5 py-2.5 text-sm"
            >
              <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" weight="bold" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="border-feedback-error/40 bg-feedback-error/10 text-feedback-error flex items-start gap-2 rounded-md border px-3.5 py-2.5 text-sm"
            >
              <WarningCircle className="mt-0.5 h-4 w-4 shrink-0" weight="bold" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {loadingList ? (
            <p className="text-muted-foreground text-sm">Loading saved passkeys…</p>
          ) : passkeys.length > 0 ? (
            <ul className="divide-outline-default border-outline-default divide-y rounded-md border">
              {passkeys.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Key className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-foreground truncate text-sm font-medium">
                        {item.name || "Device passkey"}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {formatCreatedDate(item.createdAt)}
                        {item.backedUp ? " · Synced" : ""}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={deletingId === item.id}
                    onClick={() => handleDeletePasskey(item.id)}
                    aria-label={`Remove passkey ${item.name || "Device passkey"}`}
                    className="text-muted-foreground hover:text-feedback-error min-h-11 gap-1.5"
                  >
                    <Trash className="h-4 w-4" aria-hidden="true" />
                    <span>{deletingId === item.id ? "Removing…" : "Remove"}</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-outline-default bg-surface-inset text-muted-foreground rounded-md border px-4 py-3 text-sm">
              No passkeys added yet.
            </p>
          )}
        </div>
      </CardContent>

      <CardFooter>
        {passkeySupported ? (
          <form
            onSubmit={handleAddPasskey}
            className="flex w-full flex-col gap-3 sm:flex-row sm:items-center"
          >
            <label htmlFor="passkey-name" className="sr-only">
              Passkey label
            </label>
            <input
              id="passkey-name"
              type="text"
              maxLength={48}
              value={deviceName}
              onChange={(event) => setDeviceName(event.target.value)}
              placeholder="Label (optional, e.g. MacBook or iPhone)"
              disabled={adding}
              className="border-outline-default bg-background text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-ring min-h-11 flex-1 rounded-lg border px-3.5 text-sm shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)] focus-visible:ring-2 focus-visible:outline-none"
            />
            <button
              type="submit"
              disabled={adding}
              className="bg-foreground text-background focus-visible:ring-ring focus-visible:ring-offset-background inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium shadow-xs transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:translate-y-px disabled:opacity-50"
            >
              <Fingerprint className="h-4 w-4" weight="bold" aria-hidden="true" />
              <span>{adding ? "Adding passkey…" : "Add passkey for this device"}</span>
            </button>
          </form>
        ) : (
          <p className="text-muted-foreground text-xs">
            This browser doesn’t support device passkeys. Email sign-in links remain available.
          </p>
        )}
      </CardFooter>
    </Card>
  );
}
