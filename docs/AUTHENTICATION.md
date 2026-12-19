# Chrondle Authentication Guide

## Overview

Chrondle uses self-hosted **Better Auth** mounted at `/api/auth/[...all]` on the OpenNext Cloudflare Worker, backed by Cloudflare D1 (`chrondle-auth`, binding `AUTH_DB`) and Cloudflare Email Sending (`EMAIL`, sender `chrondle@forms.mistystep.io`).

Players can:

- Play daily Classic, Order, and Table puzzles immediately as a guest with local progress
- Sign in passwordlessly via one-tap email links (10-minute single-use hashed tokens)
- Create or sign in with device passkeys (WebAuthn) and manage passkeys in `/settings`
- Keep existing streaks, archive history, Atlas keepsakes (`v1/<legacyId>` read-fallback), admin role, and Stripe subscriptions seamlessly intact

## Architecture

- **Auth server:** `src/lib/auth/server.ts` + `src/app/(app)/api/auth/[...all]/route.ts`
- **D1 schema:** `migrations/0001_better_auth.sql` (`user`, `session`, `account`, `verification`, `passkey`, `jwks`, `rateLimit`)
- **Backend JWT verification:** Better Auth `jwt()` mints short-lived `ES256` JWTs (`aud: "convex"`, `iss: "https://www.chrondle.app"` in production) verified against `/api/auth/jwks` by `convex/auth.config.ts` and `backend/src/engine/auth.ts`.
- **Client bridge:** `src/components/providers.tsx` uses `ConvexProviderWithAuth` + `useConvexBetterAuth`.
- **Account continuity:** `convex/users/helpers.ts` resolves users via `by_auth_subject`, then `by_clerk`, then verified-email continuity match (`by_email`, unlinked rows only) so returning players retain their original `users._id`, legacy `clerkId`, streaks, plays, `stripeCustomerId`, and R2 Atlas keepsakes (`v1/<legacyId>`).
- **Admin roles:** Better Auth `admin()` plugin emits the `role` claim in JWTs and sessions; `convex/lib/auth.ts:requireAdmin` enforces `role === "admin"`.

## Environment Configuration

- `BETTER_AUTH_SECRET` (Worker secret, 32+ chars): signs session cookies and encrypts JWKS private keys.
- `EMAIL_FROM` (Worker var): `chrondle@forms.mistystep.io`.
- `AUTH_DB` (D1 binding): `chrondle-auth` (`300c23e6-cd3b-4c29-aaa4-fad259fb54ea`).
- `EMAIL` (Cloudflare `send_email` binding with `remote: true`).
- `ADMIN_EMAILS` (optional Worker secret/var): comma-separated verified admin emails auto-promoted on verified sign-in.
