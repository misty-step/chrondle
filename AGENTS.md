# Chrondle

- Puzzle integrity: never leak the target year or era outside the 6 hints; internally negative = BC and positive = AD, display BC/AD.
- Use local-day semantics via `src/lib/time/dailyDate.ts`; never use UTC `getDailyPuzzle` in UI components.
- Convex deployments: DEV is `handsome-raccoon-955`, PROD is `fleet-goldfish-183` (live user data); invoke CLI functions as `dir/file:fn`.
- Keep the Stripe webhook URL at `https://www.chrondle.app/api/webhooks/stripe` (POST does not follow redirects).
- Use Bun (not npm/pnpm) and `motion` (not `framer-motion`).
