# Chrondle product

The accepted product contract for Chrondle, written as player stories. `SPEC.md`
records what the running game does today. When a build slice ships one of these
stories, that slice updates `SPEC.md` to match. Look and feel live in
`DESIGN.md`.

Intent: chat:phaedrus/t3541u. Accepted: round one chat:phaedrus/t3543u, round
two chat:phaedrus/t3549u (relayed by Kaylee). Research:
[MIS-1274 options page](https://artifacts.mistystep.io/artifacts/2026-11/mis-1274-chrondle-reimagining.html).

## Who it is for and its one job

- Chrondle is for daily-puzzle players: people who already play Wordle or
  Connections every morning. For them, history is the flavor, not homework.
- Its one job is a short, fair daily challenge that builds a player's sense of
  history. Every answer is earned through play and never leaked by the interface.

## The shape

- Two daily puzzles share one home, in the way NYT Games pairs an easy game with
  a hard one.
  - **Order** is the high-solve game: most players finish it feeling good.
  - **Classic** rewards finding an exact year in as few guesses as possible. Anyone can finish.
- Table is a separate free, same-room game for two to twelve friends. It never uses or changes daily progress. Duel stays retired.
- Money is simple and player-first. Every Classic, Order, Archive, and Table
  puzzle—plus the Atlas of Time—is free to play. Optional monthly ($0.99/month)
  and annual ($9.99/year) supporter subscriptions via Stripe fund daily puzzle
  generation, historical event expansion, and long-term maintenance.

## The daily edition

Open on a choice of games, even when returning. One person can play both dailies over breakfast. Passing the phone around should be fun too. Classic lets the room narrow the date together. Order teaches the same gesture friends will use in Table. Only Table deals private hands, on separate phones. Move among all three and the archives without losing a decision.

- Classic takes one year per guess. Open up to six clues. Keep every revealed clue readable and count the clues in hand at each guess. Only an exact hit finishes the puzzle. Keep trying without a limit. A miss says earlier or later and joins the player's illustrated timeline.
- Order starts with one dated story. Each correctly placed story counts once. A six-event game has five decisions. Stop after each reveal until the player advances. A mistake corrects itself and never blocks the next play. Keep earlier arrangement sessions playable and their recorded results legible.
- In Table the host chooses a race or a shared goal at the start of each match. Race the other players over five 45-second rounds, or pool points to reach three per player over five 60-second rounds. In both games everyone chooses privately. A wrong double matters. Show the split vote and the year together before the host deals again.
- Show daily completion, the reset in local time and archive access in the same place. Keep the existing score histories, eligibility, subscription and account boundaries. Keep drafts on this device, scoped to player and puzzle. Past dates and Table never earn daily credit.

## Home

- P-01: When I open chrondle.app, I see today's Order and Classic in one place,
  each showing whether I've played it today. One tap starts either one. No
  sign-in, tutorial or question comes before play.
- P-02: I see one daily streak. A day counts when I finish at least one of the
  two puzzles. I also see the countdown to the next local midnight.

## Table

- P-03: We can share a short code or link with friends, join on individual phones without accounts and recover a seat after reloading.
- P-04: We start together with two dated events. Everyone places each new story privately into a gap on our shared timeline. Once per game I can double my bet, risking a point if wrong.
- P-05: We see where the event belongs, who chose each gap, and how our scores changed. After five stories we can play again in the same room.

## Order (high-solve)

- P-10: I start with one anchor event already on a timeline, with its year shown.
- P-11: The other events come to me one card at a time. Each is a short story.
  I place the card before, after or between the events already on the timeline.
  I can tap to place it; dragging is optional.
- P-12: As soon as I place a card, its year appears. If I placed it wrong, it
  moves to its true position, so the timeline is always correct and each card
  teaches me something.
- P-13: Each placement is worth one. A miss shows my selected gap and the correct placement.
- P-14: Target: at least 85% of players who start Order place no more than one
  card wrong.

## Classic

- P-20: Enter one year, with BC or AD. No year zero.
- P-21: Get only Earlier or Later on a miss. Read the year's other stories freely.
- P-22: Keep all valid guesses on a growing timeline, and resume on return. Repeating a guess costs nothing.
- P-23: Win on the exact year. See an unambiguous verdict, the year and the guess count. Fewer guesses is better.
- P-24: Keep previously earned wins, misses and started range games intact. Archive play stays separate.

## After each puzzle

- P-30: I get a "what really happened" card: a few plain sentences on what
  happened and why it mattered, with a source link for every event in the puzzle.
- P-31: I can share my result in one tap as a compact, spoiler-free grid with the
  puzzle number and a link. Classic includes the number of clues used at every guess, even on long runs. Table separates a private invitation from the public result. It never shows a year, a clue or a promotional
  sentence.
- P-32: After my first-ever finished puzzle, Chrondle may ask me one optional
  question with fixed answers. I can skip it. My answer is kept only as an
  anonymous count. It is never tied to me, and it never comes before play.

## Puzzle making (fully AI)

- P-40: Every puzzle is written and checked by AI. No human editor or spot check
  stands between generation and publication.
- P-41: Generation drafts the puzzle. A separate editor checks it against a
  written rubric before it can publish. Under the rubric:
  - each clue is a short story with a surprising or human detail, not a dry
    chronicle line;
  - each clue has a source that supports it;
  - each puzzle has at least one clue that gives a typical player a way in;
  - no clue gives the year away through numbers, era words or anachronisms;
  - the difficulty fits the solve-rate target for that mode.
- P-42: A puzzle that fails the editor is revised or replaced before its day
  arrives. A day never goes without a puzzle, and an unchecked puzzle never
  publishes.

## Fairness and privacy

- P-50: Nothing in the interface hints at the answer. That rules out
  answer-based defaults, proximity hints and inputs that change near the answer. Only a submitted guess gives direction.
  Every Order card's year stays hidden until the card is placed.
- P-51: Measurement stays anonymous, as `SPEC.md` describes. Three things are
  added: per-mode completion and solve booleans, so the two solve-rate targets
  can be measured; the count from P-32's optional question; and nothing that
  identifies a player.

## Not now

- No themed or weekly edition, no friends or badge inventory, no paid streak protection,
  and no new prices.

## December follow-up

- Open the cover and return home through Chrondle's own mark. Switch games and browse the archive as distinct tasks. Keep unfinished decisions when navigating. Choose System, Light or Dark and return to System at any time.
- Play the unlimited version of Closer as Classic. Keep the practice boards isolated and make each verdict explicit.
- Classic, Order and Table draw from one event library. A Table deal reserves no daily events and never reveals an unpublished puzzle. Keep each started room on its original hand. Every publishable fact should carry evidence, a date and its precision. Illustrate Classic and Order events as they enter the daily rotation. Commission each event once through Nano Banana 3 Batch, within a recorded budget. Reuse its permanent illustration across all modes. Draw new Table hands from illustrated, published history. Leave older archive entries in type until their events recur. Never generate on a page view, a Table deal or a bulk archive scan. Separate day-to-day puzzle scheduling from adding new history to the library. Prove new puzzle selection against fixtures and existing schedules before changing live generation.
- Daily art is ready only when a real scheduled batch has published and the public site serves every event for each live local day. Verify this before web activation. Check both calendars independently every 15 minutes, including the next edition an hour before its earliest midnight. Keep gameplay available on a miss. Reconcile outstanding events for every still-live date without repeating paid work, resetting the monthly allowance or commissioning archival art.

## Atlas of Time and mastery

- After I finish Classic or Order, including an archive I can play, I can keep the stories of that edition in my free Atlas. I can see how discoveries from different games fit together in time. Finding a story twice keeps one copy. I can revisit it without replaying or buying the archive. Unfinished games and Table hands stay out.
- I can explore chronologically, move between centuries, see related discoveries, keep favorites and rediscover a story. I can start without an account and carry my collection forward when I sign in. Another player on the same device sees their own collection.
- Show my personal bests, first-guess distance, strengths across history and change over time when there is enough evidence. Recognize an exact first guess, a one-clue solve in at most three guesses, a first guess within five years, five perfect placements and an exceptional daily pair. Preserve my old scores, daily eligibility and unlimited guesses. Keep answers and private history off share cards.
- Give me one worthwhile observation after a finish. I can leave satisfied, with nothing to catch up on. No quotas, leaderboards, friend features or new game modes in this edition.

## Passwordless accounts, continuity, and supporter checkout

- **Play without a wall, carry everything forward:** Guests play today's Classic, Order, Archive, and Table immediately with no sign-up gate. Signing in preserves in-progress drafts, daily streaks, completed puzzle history, and the browser's guest Atlas keepsakes seamlessly under the player's account.
- **Unified passwordless authentication (Better Auth on D1):** Players sign in on phone or desktop using one-tap, single-use email sign-in links (valid for ten minutes) or device passkeys, with no passwords to create or reset. Returning players retain uninterrupted access to their existing profile, streaks, archive history, R2-synced Atlas keepsakes, admin access, and active Stripe billing.
- **Optional Stripe supporter checkout:** Signed-in players may choose a Monthly ($0.99/month) or Annual ($9.99/year) supporter subscription via Stripe Checkout and manage or cancel anytime in Account Settings through the Stripe billing portal.

## Licensing, legal transparency, and live vitals

- **MIT open-source license:** Chrondle's source code is published under the MIT License (`LICENSE`), while Misty Step retains ownership of its brand marks, original commissioned artwork, and live service operation.
- **Plain-English Light/Dark legal pages:** Standalone `/privacy` and `/terms` pages linked in the footer follow Chrondle's native Light/Dark/System theme, identify Misty Step (`hello@mistystep.io`) as operator and State of Tennessee as governing law, and transparently describe Better Auth passwordless/passkey accounts, Cloudflare R2 Atlas sync, Stripe supporter billing, anonymous PostHog analytics, and privacy-scrubbed Sentry error reporting.
- **Live release confirmation:** Production health reporting (`/api/health`) exposes the exact live release version, commit revision, and backend health status so Overmind Vitals and Overview confirm every deployment cleanly.
