"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NavbarButton } from "@/components/kit/NavbarButton";
import {
  BookOpen,
  GearSix,
  SignIn,
  SignOut,
  SlidersHorizontal,
  UserCircle,
} from "@/components/kit/icons";
import { AuthSkeleton } from "@/components/skeletons/AuthSkeleton";
import { signOutAccount, useAppAuth } from "@/lib/auth/client";
import { playSound } from "@/lib/sound/soundEngine";

interface AuthButtonsProps {
  className?: string;
}

function accountInitial(displayEmail: string | null, name: string): string | null {
  const source = name.trim() || displayEmail?.trim() || "";
  if (!source) return null;
  return source[0]?.toUpperCase() ?? null;
}

export function AuthButtons({ className }: AuthButtonsProps) {
  const { isLoaded, isSignedIn, user } = useAppAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!isLoaded) {
    return (
      <div className={className}>
        <AuthSkeleton />
      </div>
    );
  }

  if (isSignedIn && user) {
    const initial = accountInitial(user.displayEmail, user.name);
    const label = user.displayEmail ?? "Passkey account";

    return (
      <div ref={containerRef} className={`relative flex items-center ${className ?? ""}`}>
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
            playSound("toggle", { variant: open ? "low" : "high" });
          }}
          aria-label="Account menu"
          aria-expanded={open}
          aria-haspopup="menu"
          title={label}
          className="text-foreground hover:bg-surface-inset focus-visible:ring-ring focus-visible:ring-offset-background flex h-11 w-11 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {initial ? (
            <span className="border-foreground/30 bg-surface-elevated text-foreground flex h-8 w-8 items-center justify-center rounded-full border font-mono text-xs font-semibold">
              {initial}
            </span>
          ) : (
            <UserCircle className="h-6 w-6" weight="bold" aria-hidden="true" />
          )}
        </button>

        {open && (
          <div
            role="menu"
            aria-label="Account options"
            className="border-outline-default bg-surface-elevated shadow-elevation-2 absolute top-full right-0 z-50 mt-2 w-56 max-w-[calc(100vw-2rem)] rounded-xl border p-1.5"
          >
            <div className="border-outline-default border-b px-3 py-2.5">
              <p className="text-foreground truncate text-sm font-medium" title={label}>
                {label}
              </p>
              <p className="text-muted-foreground font-mono text-[11px] tracking-wider uppercase">
                {user.isAdmin ? "Admin account" : "Signed in"}
              </p>
            </div>

            <div className="py-1">
              <Link
                href="/settings"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="text-foreground hover:bg-surface-inset flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm transition-colors"
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Settings &amp; billing</span>
              </Link>

              <Link
                href="/atlas"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="text-foreground hover:bg-surface-inset flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm transition-colors"
              >
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Atlas of Time</span>
              </Link>

              {user.isAdmin && (
                <Link
                  href="/admin/dashboard"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="text-foreground hover:bg-surface-inset flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm transition-colors"
                >
                  <GearSix className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Admin dashboard</span>
                </Link>
              )}
            </div>

            <div className="border-outline-default border-t pt-1">
              <button
                type="button"
                role="menuitem"
                disabled={signingOut}
                onClick={async () => {
                  setSigningOut(true);
                  try {
                    await signOutAccount();
                    setOpen(false);
                    router.refresh();
                  } finally {
                    setSigningOut(false);
                  }
                }}
                className="text-feedback-error hover:bg-feedback-error/10 flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm font-medium transition-colors disabled:opacity-60"
              >
                <SignOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{signingOut ? "Signing out…" : "Sign out"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const signInHref =
    pathname &&
    pathname !== "/" &&
    !pathname.startsWith("/sign-in") &&
    !pathname.startsWith("/sign-up")
      ? `/sign-in?redirect_url=${encodeURIComponent(pathname)}`
      : "/sign-in";

  return (
    <NavbarButton
      href={signInHref}
      title="Sign in to save progress across devices"
      aria-label="Sign in to your account"
      overlayColor="primary"
      className={className}
    >
      <SignIn className="h-5 w-5" />
    </NavbarButton>
  );
}
