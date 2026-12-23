# Chrondle behavior

This file records what the running game does today. The accepted target is
`PRODUCT.md`; each build slice reconciles this file with it.

## What it does

Chrondle is a daily history puzzle: players use historical clues to find one exact year in Classic or put events in chronological order in Order.

## What it enables

Curious players can enjoy a short, fair daily challenge that builds their sense of history, with answers earned through play rather than leaked by the interface.

## Daily edition and archives

The cover always shows Classic, Order and Table. The two solo games follow the player's local date, with a count of today's finished games and a countdown to local midnight. The existing streak still counts Classic wins. The cover distinguishes unfinished drafts from completed games. Cross-links on each result offer the other daily game and Table.

The archive lists only earlier dates. Previous and Next stay inside the archive. Every shared Classic or Order result links to its puzzle by number. A direct numbered link for today opens the corresponding daily game. A link to a puzzle whose day has begun somewhere on Earth, but not yet for this player, opens that puzzle; it never costs the player's streak. Any later link offers the archive without opening a board. A past result can be reviewed. A filter hides completed puzzles on the current page. Unfinished choices stay on this device, keyed by game, puzzle and player. Account and subscription rules are unchanged.

Sound starts off. The speaker switches on synthesized cues for contact, clue turns, locks, misses, hits and completed games. The browser remembers this preference. A theme override travels with the player across modes in the current session. Reduced motion follows the device preference.

## Atlas of Time

A completed Classic or Order edition contributes its stories to the free personal Atlas, including completed archives. Stories with the same dated text share a print and bookmark. The timeline, full-page reader, century index, search, favorites and rediscovery controls only use collected stories. A date plate stands in for an unpublished illustration. Guest discoveries live in this browser. Signing in moves that collection to the player’s own shelf, which syncs privately. Completed account history supplies older stories. Missing guess histories and legacy whole-board scores do not count toward precision or placement statistics.

A first-guess Classic earns Bullseye. A two- or three-guess solve on the first clue earns Historian. Otherwise a first guess within five years earns Close Call. Five correct placements earn Perfect Order. Pair a Bullseye or Historian with Perfect Order on the same local daily edition for Perfect Pair. Archive results never create a pair. Marks appear on results and spoiler-free shares. Mastery compares guess counts and first-guess distances, including a five-edition comparison after ten measured Classics and a century breakdown after three in a century. Nothing in the Atlas changes game records, streaks, access or Table.

## Order

A dated story anchors the timeline. Place each of the other five events into an earlier, later or intermediate gap. Each reveal shows the date and puts that event in its correct place. The player decides when to continue. Each correct placement counts once, misses pay zero, and ties in year allow either order. The receipt includes all six dates and a spoiler-free share grid.

Previously submitted whole-board attempts and unfinished arrangements retain their original rules. New games store the five choices as verifiable arrangements plus the corrected timeline under the existing play contract. Reopening a result reconstructs its points from the choices. Historical scores stay intact.

## Table

A Parlor room code or link and one guest seat per phone connect two through twelve players. Reloading recovers that seat in the same tab. The host starts a match with the present roster. A stale host hands off to a present player. Rooms expire after six hours.

Five stories join two dated anchors. Race allows 45 seconds per story, and tied leaders share the win. Together allows 60 seconds and asks the room to score three points per player in total. Both award one point for the correct gap. Once per match each player can double for two on a hit or lose one on a miss. Timeouts score zero. Votes and the year stay hidden until everyone commits or time runs out. A reveal shows the split by gap and each player's score change. The host advances. A rematch keeps the room and resets the scores and doubles. Older rooms default to Race. Table never changes daily progress, streaks, archives or account identity.

## Retired Duel mode

- Duel is not part of Chrondle. Home, navigation and both completion screens
  keep Classic and Order as the daily games. A saved Duel preference no longer redirects
  the home page. Duel gameplay, sharing, backend functions and round selection
  are removed; no stored data is deleted or migrated.
- Former `/duel` URLs and their descendants permanently redirect (308) to
  `/`, preserving query strings. Classic, Order, billing and archives retain their behavior.

## Public discovery and legacy links

- Crawlers can read `/robots.txt` without an account. It names the canonical
  `https://chrondle.app/sitemap.xml` and disallows sign-in, sign-up, admin and
  API paths; the published directives remain unchanged.
- `/sitemap.xml` lists the home, Classic, Order, both archive indexes and both
  legal pages, with the existing change frequencies and priorities. Successful
  anonymous backend reads append Classic and Order archive puzzle-number URLs
  from 1 through their respective counts. It exposes URLs, never puzzle answers
  or player state. Missing or unavailable backend data leaves the seven static
  entries usable; recovery restores archive URLs without a redeploy.
- Bookmarked `/groups` links permanently redirect (308) to `/`, and
  `/archive/groups` plus its descendants permanently redirect to `/archive`,
  preserving the query string. `/releases` permanently redirects to
  `/changelog`, without carrying its query. Release-detail URLs remain distinct.
- These discovery/redirect responses do not create accounts, read player
  progress, change game preferences or emit browser gameplay events. Other
  routes retain their existing authorization and browser measurement behavior.

## Native release behavior

- Reviewed trunk changes are checked on the project's own native executor, not
  GitHub-hosted compute. A moved-trunk tick selects one immutable source revision,
  runs slim checks, builds once with public production settings, exercises that
  artifact locally, and promotes those same bytes. Full checks run twice daily
  even when trunk has not changed; a full failure does not hold later slim releases.
- A release reads back the serving revision on all three production hosts and
  exercises discovery, Classic entry and denied billing requests. Failed release
  smoke restores the prior Worker only when its actual backend origin matches;
  recovery is checked and the release still reports failure to the owned intake.
- A web-only release never deploys, migrates or restores the accepted backend.
- A release whose candidate changes `backend/` or `convex/` ships the backend in
  the same train run, before the web: it takes an R2 backup through the
  backend's operator backup route, deploys the backend's production
  environment, and reads `/_backend/version` back as the candidate revision.
  Only then does it deploy the web artifact and read back all three hosts. Any
  failed step rolls the backend and the web back to their prior versions
  automatically and reports failure to the owned intake; recovery never restores
  data, and the pre-deploy backup is the data recovery point.
- The train runs in a fresh Boat sandbox per release, started on a schedule
  from outside the repo, with no GitHub Actions and no standing build host in
  the release path. Production's serving version annotation, not local state,
  says what was last promoted. Credentials reach the sandbox only after the
  credential-free build and checks pass, and the sandbox is deleted after the
  run's evidence is collected.

## Player account privacy

- As a first-time signed-in player, my account is created on demand from my
  verified Clerk identity. Returning authenticated requests reuse that account
  and preserve its progress and entitlement. Anonymous requests cannot create an
  account. Account provisioning does not require a Clerk webhook or sync secret.
- As a signed-in player, I can read my own profile, account-existence result,
  subscription entitlement, Classic progress and completed puzzles, and Order
  progress and completed plays. Ownership comes from my verified sign-in, never
  from a player ID supplied in a request.
- Anonymous callers and other players cannot read my account details, discover
  whether my account exists, or retrieve either mode's progress or history.
  Unauthorized single-record reads return no record; history reads return an
  empty list and entitlement checks return false.
- Existing clients may still supply their own account/player ID. Supplying
  another player's ID never changes the authenticated owner or exposes that
  player's state.
- Server-rendered archives and settings, checkout trial checks and billing
  portal requests use the requesting player's verified identity. A server-side
  request without a verified player token has no additional account access.
- Verified identity and billing webhooks can continue their existing trusted
  internal account operations without exposing those operations as public
  account/history reads. Ordinary callers cannot invoke internal operations or
  bypass billing webhook verification. There is no Clerk webhook endpoint.

## Event operations

- As an operator, I can update event metadata and manually run year-event
  generation or metadata backfill using my authenticated admin identity.
- Anonymous callers and signed-in players without the admin role cannot perform
  these operations. Rejection happens before reading backfill work, changing
  metadata, or starting a paid generation request. Caller-supplied user IDs or
  role arguments do not grant access.
- Operational scripts authenticate with the same operator identity as the admin
  interface. Missing credentials fail before doing work. Metadata backfill uses
  the server's shared backfill pipeline, not a separate client-side paid path.
- Scheduled internal generation and backfill continue without a player identity.
- Manual single-year and bulk generation have no dry-run mode. Supplying
  `--dry-run` is rejected before any network request, provider charge or server
  write; ordinary authorized invocations retain their generation behavior.

### Editor gate rollout (MIS-1281, not yet enabled)

- The versioned P-41 rubric is `docs/rubrics/puzzle-editor-v1.json`.
  A separate OpenRouter editor adapter and bounded revision/recheck contract
  exist, with deterministic leakage rejection and per-clue source requirements.
  The internal review entry point appends exact drafts, decisions and accounting
  to a private audit table; it does not create or change scheduled puzzles.
- A private atomic scheduling entry point accepts 14–31 consecutive days of
  current-rubric passes in both modes. It recomputes decisions, rejects reused
  passes and existing unreviewed dates, and stores exact approved clue order
  with a review link. Supporting URLs remain in the private review, not in
  player-facing puzzle documents. A failure commits no partial calendar.
  Retrying the same horizon is idempotent; altered linked clues are rejected.
  The asynchronous composition optimizer cannot change editor-approved clues.
- This scheduling entry point is not connected to production generation yet.
  The existing event Generate → Critic → Reviser pipeline and daily puzzle
  scheduling still run as before. No 14-day passed buffer or scheduled-puzzle source backfill
  is claimed by this change. P-40–P-42 remain unfulfilled until that rollout.
- Enabling a fail-closed publication gate before populating its passed buffer
  would risk empty days. Activation and buffer validation require an authorized
  non-production backend; neither production data nor credentials are migrated
  by this draft.

## Classic player journey

- US-001: Open the daily puzzle by local date without signing in. A ready puzzle
  emits `game_loaded` once per visit. The first illustrated clue and a single
  year field are available when saved play has resolved.
- US-002: Unlock at most six clues, keeping all opened stories readable. Store the cumulative count with every guess. Art follows the visible story only.
- US-003: Enter a year and choose BC or AD. Exclude year zero, out-of-bounds
  years and duplicates. A miss adds a timeline entry and says only Earlier
  or Later. Keep going until exact. Save the draft and timeline by puzzle and
  player on this device. Preserve prior range receipts and allow an unfinished
  range to resume under its own rules.
- US-004: Only the exact answer commits a completion. Persist the win through the
  existing exact-year contract. Keep the attempt count in the local receipt.
  Show the year, guess count and a spoiler-free share sheet. Focus the verdict.
  Emit `guess_submitted` and `game_completed` on accepted commit only.
- US-005: After daily completion I see the local-midnight countdown and can
  request an all-day calendar reminder. Clicking it emits `reminder_optin` with
  game mode, never calendar content or account details.

## Privacy-safe measurement

Page visits and these five story events use one anonymous, host-scoped browser
identifier and SDK sessions. They include `app=chrondle`, source revision,
environment and a synthetic-traffic flag. Isolated builds and detected automation
are synthetic; usage consumers exclude synthetic/non-production events.

Only route templates, bounded counts, booleans and enumerated modes are sent.
Never send account IDs, emails, input/clue text, guessed/target years, raw private
paths, URL queries/fragments, referrers, identifying IPs or user-agent strings.
No person profiles, autocapture, session recording, surveys or exception capture.
Respect Do Not Track. The anonymous cookie expires after 30 days. Missing keys,
failed SDK loads and analytics outages never block gameplay. The official SDK
owns transport, batching and retries, not a second event collector.

## Browser failure reporting

- As a player, handled application errors, uncaught browser errors and unhandled
  promise rejections reach the existing remote error service with the build's
  exact source revision and environment, so an operator can identify the release.
- Reports redact emails and credentials before leaving the browser. They do not
  collect account identity, cookies, request headers, page query strings, replay,
  analytics or interaction breadcrumbs.
- The existing owned alert intake receives new errors and unhandled failures.
  An unavailable or rejecting error service never blocks gameplay; later errors
  can be reported once the service recovers. No persistent retry queue is kept.

The game's remaining observable behavior still needs specification; absence here
does not establish new gameplay, billing or persistence intent.
