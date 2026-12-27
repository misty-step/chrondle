# Production releases

[Deploy Chrondle](../.github/workflows/deploy.yml) runs on pushes to `master`
on GitHub-hosted Linux. Require independent review before merging. Only
`master` can use the Production environment. Runs are serialized, and the
workflow skips a superseded commit before promotion. There is no timer.

## First merge and later releases

1. Test sign-in, backups and recovery. Build the exact merge with
   `web/production.json`, bundle both Workers without secrets and exercise
   the packaged website locally. The first merge includes 0.26.0 from
   `014bf8a`. Its live revision will be the new merge commit.
2. Record the single 100% serving version ID and source commit of each Worker
   in the run log. Verify the website uses the expected backend. Compare
   `backend/` and `convex/` against the **serving backend commit**.
   At cutover the site is at `27d604b` and the backend at `e122c44`.
3. With backend changes, including this first release, ask the live backend
   to make a backup. Stop unless it returns a backup name. Record that name,
   switch `chrondle-backend` to the new version and check Cloudflare and
   [the backend revision](https://chrondle-backend.mistystep.io/_backend/version).
   Website-only releases skip backup and backend deployment.
4. Switch `chrondle`. Check the serving version, health, backend connectivity
   and discovery on all three domains. Check Classic, Order and Table, the
   rejection of invalid Table and billing requests at www, and the backend
   revision again. [Public health](https://www.chrondle.app/api/health)
   should report 0.26.0, the merge commit and healthy checks.
5. After success, publish the changelog entry of the package version once as
   a GitHub release with an explicit Latest label (first `v0.26.0`). A change
   merged without a new version reaches players but publishes no notes.
   A failure publishing notes leaves the verified game running.

## Recovery

If a switch or live check fails, the workflow puts the prior site back first,
then the prior backend if changed. A lost switch reply counts as an attempted
change. It tries both recoveries independently, verifies both versions and the
game, and keeps the run red. **It never restores player data.** The backup
is for investigated recovery. Restoring it blindly would discard newer plays.

For a runner loss, incomplete recovery or a defect found later, check which
versions are active first. In Cloudflare Workers & Pages, open each affected
Worker's Deployments. For the site first and then the backend, select the
exact ID from that run's `Previous` line and roll back to 100%. Skip any
already restored Worker. Check the two links above against the recorded
source commits and open both games. Never switch across a change of backend
origin or an incompatible migration. Follow [ADR 0001](adr/0001-cloudflare-backend.md)
for data recovery. Disable Deploy Chrondle in Actions to pause further releases.
Correct or revert the faulty change on master before resuming. Rerunning the
current merge repeats verification and skips versions already serving.

## Access and boundaries

Only the promotion step receives the three Production secrets. No secrets
are needed from the repository. The public log may contain version IDs, commit
IDs and the backup name. Keep operator responses and backup contents private.

- `CLOUDFLARE_API_TOKEN` needs Workers Scripts Write on account
  `b069014f6a46558ea9146fb6c4ff8f6c`. The token is account-wide.
  [The deploy script](../scripts/deploy.py) checks the two Worker names and
  account before uploading. It disables resource provisioning and changes
  versions only. No DNS, routes, schedules, storage permissions or database
  migrations are involved. Changes requiring those need separate review.
- `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` belong to a Service Auth
  identity on **Chrondle production backend operators** at
  `chrondle-backend.mistystep.io/_backend/admin`. The backend must also
  allow that exact machine ID in `BACKEND_OPERATOR_ACCESS`. The script sends
  these headers only on `POST /_backend/admin/backup` and refuses redirects.

For an offline recovery rehearsal, run
`python3 -m unittest discover -s scripts -p 'test_deploy.py'`.
The tests simulate failures including a lost reply and a failed restore.
The first reviewed merge is the first test of real production writes.

## Table service

Table runs behind the web Worker's private TABLE service binding. Its only public entry is the web Worker's /api/table. A dedicated Worker owns the room namespace so the web Worker never crosses a Durable Object migration on rollback. A room expires after six hours. Never delete its namespace on rollback.

For a change to web/table.mjs, web/wrangler.table.json, src/table or the vendored Parlor core, build and verify the room Worker before promoting the web Worker. Run both environments together for local proof with `bun x wrangler dev --local -c .release/wrangler.json -c web/wrangler.table.json`. Check host creation, guest join, hidden choices, simultaneous reveal, recovery and rematch. The preview and staging bindings name their own environments. Never bind them to live rooms.

Package the room Worker with a credential-free `bun x wrangler deploy --config web/wrangler.table.json --dry-run --outdir <stage>`. Promote only the verified bundle, using the same configuration with main set to the emitted module and no_bundle enabled. Keep the room protocol compatible with the prior web client. Read back the serving version before the web release. A failed web launch can restore its prior version while the private service stays in place. Later changes to the room service can restore its previous compatible version without moving the web pointer.

### Verify public print caching

After both Workers are serving, run `node scripts/qa/print-cache.mjs` with
Node 24, the project dependencies and Google Chrome installed. It defaults
to `https://www.chrondle.app` and accepts a deployed HTTPS origin as its
first argument. The health revision identifies only the web Worker.

The check opens Classic in a fresh browser, follows its public print lookup
to the JPEG and discovers the current hashed images and fonts in the CSS.
It checks one-year immutable caching and replays each ETag outside the
browser cache. A match must return an empty 304 with the same validator and
cache policy. A stale tag must return the original print bytes. If only
`/api/prints/` fails, check the serving Table version separately.

## Daily illustrations

The scheduled `chrondle-press` Worker is private. Its only credential is the
Chrondle project's `GEMINI_API_KEY` Worker secret. Keep the secret out of the
web, Table, CI and build environments. With no key, the schedule is idle.
Package `web/wrangler.press.json` with the same dry-run and source annotation
as Table. Keep both bindings pointed at the existing private
`chrondle-event-prints` R2 bucket across releases. Never reset this bucket
during a rollback.

Each quarter hour the Worker checks the active batch or takes the next
three unillustrated events. Each planned date comes from both daily calendars,
including anchors, through tomorrow. The UTC scan picks queued editions.
Player dates still use local time. Old archive visits and Table starts never
commission artwork. The Worker checks the event ID and dated text before
submitting. It reserves $0.04 per request against an estimated $11 monthly
allowance, reconciles returned tokens and stops new requests at the threshold.
This is an application estimate. Review the Gemini invoice and update rates
in `web/press.mjs` when pricing changes.

The private `state.json` holds the last planned date, monthly spend, pending
queue, reservation and completed cards. There is one writer using conditional
updates. A missing state fails closed. Keep this object and the immutable
`ledger/`, `lookup/` and `art/` records together. The public read route accepts
only opaque lookup and image keys. Corrupt or filtered results stay in type.
After an ambiguous submission, match the reserved label to the provider job
before restoring the job name under an ETag check. Never replay a paid request
on a timeout. Each ledger receipt records the job, usage and image hashes.
Review any incomplete batch before taking further action.

Table omits editions that could still be live or queued. It retains previous
hands already in progress. During early growth a rematch may reuse only the
minimum number of years needed to fill seven places. With fourteen eligible
years, two successive hands always have different years.

### Daily art readiness and recovery

The game release does not deploy the private press or Table. A daily
illustration can be missing while the game works, so the former private
batch receipt and bucket checks no longer block a game release. Check
changes to the illustration service separately, including its schedule,
Worker secret and a completed publication. Keep the existing bucket intact.

Run `python3 scripts/daily_art.py` without credentials for the public check.
The Daily illustration coverage workflow runs the same check every 15 minutes
on GitHub-hosted Linux. Failed runs raise Actions errors with date, mode and
slot numbers. The read-only check fetches every required JPEG independently
of the registry and compares hashes. It also rejects missing credentials,
failed runs and heartbeats aged 30 minutes or more. The public status route
returns only the last scheduled timestamp and a bounded outcome.

At 09:00 UTC the check starts requiring tomorrow's edition, one hour before
UTC+14 opens it. Through 11:59 UTC yesterday remains required for UTC-12.
The press rebuilds demand from those live dates and tomorrow whenever no
job is active. It repairs missing lookups from stored originals, never
commissions an archive scan, and charges each batch to its puzzle month.
The date cursor tracks planning only. `months` tracks spend across rollovers.
`lastPublication` points to a completed scheduled receipt. A billed row with
no valid image remains in `failed`. Reconcile it against the provider job
and immutable receipt before any retry. Investigate missing originals,
stale credentials, budget stops and conflicting indexes in place. Never
reset the registry or remove a reservation to make a check pass.
