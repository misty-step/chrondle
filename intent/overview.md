# Chrondle — Product Overview

Chrondle (`chrondle.app`) is a daily pocket history game from Misty Step, built for players who enjoy a short, fair morning challenge alongside Wordle or Connections. History is the flavor, not homework: every answer is earned through play, nothing in the interface leaks a date or era, and a player can jump straight into today's puzzles with zero sign-up wall.

## Who It Is For

- Daily-puzzle players looking for a five-minute habit on phone or desktop—over coffee alone or passed around the breakfast table.
- Groups of two to twelve friends looking for a quick, free, same-room party game on their own phones with no accounts required.
- Curious readers who enjoy keeping the illustrated historical stories they discover in a personal chronological keepsake book.

## Core Game Loop

Opening Chrondle presents a single daily edition uniting three distinct ways to play, plus a browseable Archive and the personal Atlas of Time. Players can move freely among all three modes and the archive without losing an in-progress decision.

### Classic (Exact-Year Deduction)

- **One year per guess:** Players deduce the exact year (BC or AD, with no year zero) shared by a curated set of historical events.
- **Open illustrated clue bank:** Up to six story clues can be opened on demand. Every revealed clue remains readable alongside its commissioned engraving, and each submitted guess records how many clues were open at that moment.
- **Unlimited tries, fair direction:** Only an exact match completes the puzzle. Each miss tells the player only **Earlier** or **Later** and joins a growing vertical illustrated timeline; repeating a guess costs nothing.
- **Unambiguous finish:** Winning reveals the exact year, total guess count, a plain-English "what really happened" summary with source links, and a compact, spoiler-free share card that includes the puzzle number, clue counts per guess, and link without ever leaking the year or clues.

### Order (High-Solve Chronological Placement)

- **Start from one anchor:** Each puzzle begins with a single dated story already pinned to a chronological spine.
- **One card at a time:** Five additional historical stories arrive one by one. Players tap (or optionally drag) the gap before, after, or between placed events.
- **Immediate, self-correcting reveal:** As soon as a card is placed, its year appears. If placed in the wrong gap, the chosen gap is shown alongside the card moving into its true chronological position so the timeline always teaches rather than blocks.
- **Accessible solve rate:** Each placement scores one point; the editorial target is for at least 85% of players who start Order to finish with at most one mistake.

### Table (Same-Room Party Mode)

- **Frictionless room play:** A host opens a room and shares a short code or link. Two to twelve friends join on their own phones without accounts and can recover their seat after reloading.
- **Two match formats:** At match start, the host picks either a competitive **Race** (five 45-second rounds) or a cooperative **Shared Goal** (five 60-second rounds pooling points to reach three per player).
- **Private hands & double stakes:** Starting from two dated anchor events, everyone chooses a gap privately on each round. Once per match, a player may double their bet—gaining extra credit if right or risking a point if wrong.
- **Shared reveal, isolated from daily progress:** Before the host deals the next card, the room sees the event's year, true placement, split votes, and score changes. Table draws from illustrated published history, keeps each started room on its original hand, never reserves unpublished daily puzzles, and never modifies daily streaks or the Atlas.

## Daily Edition, Streaks, and Archive

- **Local-midnight daily schedule:** Daily Classic and Order puzzles follow the player's local calendar day, showing completion state for both modes and a countdown to the next local midnight.
- **One unified daily streak:** Finishing at least one of today's two daily puzzles counts for the day's streak. Past archive editions and Table matches never earn or break daily streak credit.
- **Full puzzle archive:** Players can browse and play past Classic and Order editions independently of today's daily run, with archive status clearly distinguished from today's issue and a direct path back to the archive collection.
- **Autonomous editorial quality & permanent art:** Puzzles are drafted and checked against a strict fairness rubric before publication so every clue is human, sourced, approachable, and free of date leaks or anachronisms. Each daily event commissions one permanent illustration reused consistently across Classic, Order, Archive, and Table; missing artwork degrades cleanly to readable typography.

## Atlas of Time & Personal Mastery

- **Automatic keepsake book:** Finishing any Classic or Order puzzle—daily or archive—adds its discovered stories to the player's free **Atlas of Time**. Unfinished sessions and Table hands stay out.
- **Chronological exploration:** Players can browse their collected discoveries across centuries along a navigable chronological ruler, view neighboring events and sources, mark favorites, and revisit unlocked stories without replaying. Finding the same story twice keeps a single deduplicated entry.
- **Restrained mastery signals:** When a player has enough history, the Atlas surfaces personal bests, first-guess distance, historical strengths, and change over time—plus understated printer's seals for exceptional finishes (exact first guess, one-clue solve in three or fewer guesses, first guess within five years, five perfect Order placements, or an exceptional daily pair). Statistics stay in the Atlas, never cluttering active play.
- **Private by default:** Guests start building their Atlas immediately in their browser; signing in merges the browser's guest discoveries into the player's private cloud-synced Atlas so they can open their collection on any device, while keeping different players on the same device isolated.

## Passwordless Accounts & Guest-to-Account Continuity

- **Play first, sign in when ready:** No account, tutorial, or survey blocks today's puzzles. Unfinished drafts and daily progress are preserved locally per player and puzzle.
- **Passwordless email links and device passkeys:** Players sign in on phone or desktop with a one-tap, single-use email sign-in link (valid for ten minutes) or a device passkey—never managing or resetting passwords.
- **Zero-lockout continuity:** When a guest signs in or a returning player authenticates after account migration, Chrondle preserves their in-progress drafts, daily streak, completed Classic and Order history, saved Atlas keepsakes, admin privileges, and active supporter subscription seamlessly without losing progress or requiring re-subscription.
- **Account settings:** Signed-in players can manage device passkeys, link or update their sign-in email, view and manage supporter billing, and sign out cleanly in Light, Dark, or System appearance on 390px phones and desktop.

## Supporter Checkout & Sustainability

- **Every puzzle free to play:** Daily Classic, Order, the full Archive, Table, and the Atlas of Time remain playable for free with no ads and no paywall blocking play.
- **Optional supporter plans:** Players who want to fund ongoing daily puzzle curation, event research, and long-term maintenance can subscribe as a Monthly Supporter ($0.99/month) or Annual Supporter ($9.99/year) through Stripe Checkout.
- **Self-service billing:** Active supporters can update payment details, review invoices, or cancel at any time from Account Settings via the Stripe billing portal.

## Craft, Privacy, Legal, and Operational Foundations

- **Editorial almanac craft & theme parity:** Chrondle honors System, Light, and Dark appearance across every screen—cover, game boards, Archive, Atlas, Account Settings, Supporter Checkout, Changelog, and Legal pages—with keyboard accessibility, reduced-motion respect, optional tactile sound starting silent, and zero layout shift.
- **Open-source licensing & plain-English legal pages:** Chrondle is released under the MIT License (`LICENSE`). Standalone, native-themed Light/Dark `/privacy` and `/terms` pages are linked from the footer on every page, naming Misty Step as operator (`hello@mistystep.io`), State of Tennessee governing law, and plain-English disclosures for passwordless sign-in and passkeys, Stripe supporter billing, Cloudflare R2 Atlas storage, anonymous privacy-first product analytics (PostHog with no person profiles, IP zeroing, and Do Not Track respected), and privacy-scrubbed client error reporting (Sentry).
- **Live release visibility:** Every production release cuts a semantic version, publishes readable release notes on `/changelog`, and reports exact live release version, commit revision, and healthy service status for continuous operational verification.
