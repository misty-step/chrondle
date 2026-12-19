"use client";

import { useCallback, useMemo } from "react";
import { createAuthClient } from "better-auth/react";
import { adminClient, jwtClient, magicLinkClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import { isAdminRole, visibleEmail } from "./shared";

export const authClient = createAuthClient({
  plugins: [magicLinkClient(), passkeyClient(), adminClient(), jwtClient()],
});

export interface ClientAuthUser {
  id: string;
  email: string;
  displayEmail: string | null;
  emailVerified: boolean;
  name: string;
  role: string;
  isAdmin: boolean;
}

export interface ClientAuthState {
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  user: ClientAuthUser | null;
  refetch: () => Promise<void>;
}

interface CachedJwt {
  token: string;
  expiresAtMs: number;
  userId: string | null;
}

let cachedJwt: CachedJwt | null = null;
let inflightJwt: Promise<string | null> | null = null;

function parseJwtExpiryMs(token: string): number {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return 0;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

export function clearCachedConvexJwt() {
  cachedJwt = null;
  inflightJwt = null;
}

/**
 * Fetches a short-lived ES256 JWT from `/api/auth/token` for Convex WebSocket auth.
 * Caches in memory until 60s before expiry unless `forceRefreshToken` is true.
 */
export async function fetchConvexJwt({
  forceRefreshToken = false,
  expectedUserId = null,
}: {
  forceRefreshToken?: boolean;
  expectedUserId?: string | null;
} = {}): Promise<string | null> {
  const now = Date.now();
  if (
    !forceRefreshToken &&
    cachedJwt &&
    cachedJwt.userId === expectedUserId &&
    cachedJwt.expiresAtMs - 60_000 > now
  ) {
    return cachedJwt.token;
  }

  if (inflightJwt && !forceRefreshToken) {
    return inflightJwt;
  }

  const promise = (async () => {
    try {
      const response = await fetch("/api/auth/token", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        cachedJwt = null;
        return null;
      }
      const data = (await response.json()) as { token?: string };
      if (!data?.token || typeof data.token !== "string") {
        cachedJwt = null;
        return null;
      }
      cachedJwt = {
        token: data.token,
        expiresAtMs: parseJwtExpiryMs(data.token),
        userId: expectedUserId,
      };
      return data.token;
    } catch {
      cachedJwt = null;
      return null;
    } finally {
      inflightJwt = null;
    }
  })();

  inflightJwt = promise;
  return promise;
}

/**
 * Primary browser auth hook backed by Better Auth's reactive session store.
 */
export function useAppAuth(): ClientAuthState {
  const { data, isPending, refetch } = authClient.useSession();

  const user = useMemo<ClientAuthUser | null>(() => {
    const raw = data?.user as
      | {
          id: string;
          email: string;
          emailVerified?: boolean;
          name?: string | null;
          role?: string | null;
        }
      | undefined;
    if (!raw) return null;
    const role = typeof raw.role === "string" && raw.role ? raw.role : "user";
    return {
      id: raw.id,
      email: raw.email,
      displayEmail: visibleEmail(raw.email),
      emailVerified: Boolean(raw.emailVerified),
      name: raw.name ?? "",
      role,
      isAdmin: isAdminRole(role),
    };
  }, [data?.user]);

  const handleRefetch = useCallback(async () => {
    await refetch();
  }, [refetch]);

  return {
    isLoaded: !isPending,
    isSignedIn: Boolean(user),
    userId: user?.id ?? null,
    user,
    refetch: handleRefetch,
  };
}

/**
 * Adapter hook for `ConvexProviderWithAuth`. Must stay referentially stable as a
 * module-level function so Convex does not reset auth state on unrelated renders.
 */
export function useConvexBetterAuth() {
  const { isLoaded, isSignedIn, userId } = useAppAuth();

  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => {
      if (!isSignedIn) {
        clearCachedConvexJwt();
        return null;
      }
      return fetchConvexJwt({ forceRefreshToken, expectedUserId: userId });
    },
    [isSignedIn, userId],
  );

  return useMemo(
    () => ({
      isLoading: !isLoaded,
      isAuthenticated: isSignedIn,
      fetchAccessToken,
    }),
    [isLoaded, isSignedIn, fetchAccessToken],
  );
}

/**
 * Normalizes Better Auth error responses into plain human-readable messages.
 * Strips internal Zod/schema path prefixes (e.g. `[body.email] ...`) so raw
 * validation internals never reach players.
 */
export function unwrapAuthError(
  error: { message?: string; code?: string; status?: number } | null | undefined,
  fallback: string,
): string {
  if (!error) return fallback;
  if (error.status === 429) {
    return "Too many attempts. Wait a minute, then try again.";
  }
  if (error.status === 503) {
    return "Sign-in by email is temporarily unavailable. Try again shortly or use a passkey.";
  }
  const raw = error.message?.trim() ?? "";
  if (
    error.code === "AUTH_CANCELLED" ||
    /^auth cancelled$/i.test(raw) ||
    /notallowederror/i.test(raw)
  ) {
    return fallback;
  }
  if (!raw) return fallback;
  if (/invalid email/i.test(raw) || error.code === "INVALID_EMAIL") {
    return "Enter a valid email address, like you@example.com.";
  }
  if (/^\[[^\]]+\]/.test(raw)) {
    const cleaned = raw.replace(/^\[[^\]]+\]\s*/, "").trim();
    return cleaned || fallback;
  }
  return raw;
}

export async function sendSignInLink(email: string, redirectTo = "/") {
  const errorTarget = `/sign-in?error=link_expired&redirect_url=${encodeURIComponent(redirectTo)}`;
  const result = await authClient.signIn.magicLink({
    email: email.trim(),
    callbackURL: redirectTo,
    errorCallbackURL: errorTarget,
  });
  if (result.error) {
    throw new Error(
      unwrapAuthError(
        result.error,
        "Couldn’t send the sign-in link. Check the address and try again.",
      ),
    );
  }
}

export async function signInWithPasskey() {
  const result = await authClient.signIn.passkey();
  if (result?.error) {
    throw new Error(
      unwrapAuthError(
        result.error,
        "No Chrondle passkey was used on this device. Try again, or use an email sign-in link above.",
      ),
    );
  }
  clearCachedConvexJwt();
}

export async function createAccountWithPasskey(name = "Chrondle") {
  const result = await authClient.passkey.addPasskey({
    name,
    createSession: true,
  } as Parameters<typeof authClient.passkey.addPasskey>[0]);
  if (result?.error) {
    throw new Error(
      unwrapAuthError(
        result.error,
        "This device didn’t create a passkey. Try again, or use an email sign-in link.",
      ),
    );
  }
  clearCachedConvexJwt();
}

export async function addPasskeyToAccount(name = "Chrondle") {
  const result = await authClient.passkey.addPasskey({ name });
  if (result?.error) {
    throw new Error(
      unwrapAuthError(
        result.error,
        "Couldn’t add a passkey right now. If you signed in a while ago, sign out and back in first.",
      ),
    );
  }
}

export interface UserPasskeyRecord {
  id: string;
  name?: string | null;
  deviceType?: string | null;
  backedUp?: boolean | null;
  createdAt?: string | Date | null;
}

export async function listUserPasskeys(): Promise<UserPasskeyRecord[]> {
  const result = await authClient.passkey.listUserPasskeys();
  if (result?.error) {
    throw new Error(unwrapAuthError(result.error, "Couldn’t load your saved passkeys."));
  }
  return Array.isArray(result?.data) ? (result.data as UserPasskeyRecord[]) : [];
}

export async function deleteUserPasskey(id: string): Promise<void> {
  const result = await authClient.passkey.deletePasskey({ id });
  if (result?.error) {
    throw new Error(unwrapAuthError(result.error, "Couldn’t remove that passkey."));
  }
}

export async function requestLinkEmail(newEmail: string, callbackURL = "/settings") {
  const result = await authClient.changeEmail({
    newEmail: newEmail.trim(),
    callbackURL,
  });
  if (result?.error) {
    throw new Error(
      unwrapAuthError(
        result.error,
        "Couldn’t send a verification link to that address. Check it and try again.",
      ),
    );
  }
}

export async function signOutAccount(): Promise<void> {
  clearCachedConvexJwt();
  await authClient.signOut();
}
