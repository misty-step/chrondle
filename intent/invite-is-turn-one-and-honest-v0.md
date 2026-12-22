# The Invitation Is Turn One — Zero-Friction Challenge Entry & Honest v0

## Why
Misty Step's Fodder-to-Intent Council highlighted Chrondle's highest-leverage growth loop: when a friend sends a challenge or Table invite, the first moment should already be a real turn — never a lobby wall, a spoiler, or an account prompt. At the same time, Chrondle's current versioning (`1.25.0`) overstates pre-PMF maturity and lacks a canonical root `IDENTITY.md`.

## Pure User Outcomes
1. **The invitation is turn one:**
   - Opening a friend's shared puzzle link or Table challenge drops the recipient straight into a real playable turn on the exact same puzzle or room — no account required, no onboarding wall, no replaying a turn they already saw, and zero spoilers of the year, clues, or friend's answer.
   - A recipient can make their very first guess immediately above the fold on both phone (`390×844`) and desktop (`1440×900`), preserving their progress seamlessly if they reload or finish the puzzle.
2. **Sharp, effortless share loop:**
   - Finishing a Classic, Order, or Table round produces a compact, spoiler-free share card and invite link that accurately promises what the recipient will land on (and never leaks answers or private dates).
3. **Calm, honest visual craft:**
   - Ensure full OS `prefers-color-scheme` Light and Dark theme parity with crisp contrast, comfortable mobile tap targets (`≥44px`), zero horizontal overflow, and fast, immediate pacing on first load.
   - Keep zero unexplained codenames or stale copy in user-facing screens.
4. **Honest `v0` SemVer:**
   - Align Chrondle's package/release posture to honest `v0` pre-1.0 SemVer (do not signal `v1+` before verified PMF and invite-loop retention) and keep release notes plain-language.

## Falsifiable Acceptance
- Verified independently in a fresh browser across desktop (`1440×900`) and mobile (`390×844`) in both OS Light and Dark themes:
  - Opening a shared invite/challenge link lets a brand-new visitor submit a real first guess immediately above the fold with zero sign-up wall and zero spoiler leakage.
  - Reloading preserves the in-progress state cleanly.
  - Zero horizontal overflow, zero console/page errors, and comfortable mobile tap targets.
  - Root `IDENTITY.md` matches the live experience and versioning posture is honestly `v0`.
