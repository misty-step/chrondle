# Passwordless accounts and existing-player continuity

1. Replace Chrondle's legacy third-party sign-in with unified passwordless email links and device passkeys while keeping every existing player's streaks, archive, Atlas keepsakes, admin access, and active subscriptions seamlessly intact.
2. **Play first, sign in when ready.** No account, tutorial, or survey blocks today's puzzles. Unfinished drafts and daily progress are preserved locally per player and puzzle. Guests keep their streak when signing in.
3. **Passwordless email links and device passkeys.** Players sign in on phone or desktop with a one-tap, single-use email sign-in link (valid for ten minutes) or a device passkey—never managing or resetting passwords.
4. **Zero-lockout continuity.** When a guest signs in or a returning player authenticates after account migration, Chrondle preserves their in-progress drafts, daily streak, completed Classic and Order history, saved Atlas keepsakes, admin privileges, and active supporter subscription seamlessly without losing progress or requiring re-subscription.
5. **Account settings.** Signed-in players can manage device passkeys, link or update their sign-in email, view and manage supporter billing, and sign out cleanly in Light, Dark, or System appearance on 390px phones and desktop.
6. **Mobile and Light/Dark parity.** All sign-in, account, and billing management surfaces honor OS light/dark preference and feel crisp on 390px phones and desktop.
7. Better Auth on D1 carries existing profiles forward, including private R2 collections. Guest passkey registration needs `createSession: true` for immediate sign-in. An existing signed-in player can add a passkey without it.
