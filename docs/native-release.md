# Native releases in fresh Boat sandboxes

Implements SPEC.md's Native release behavior (31d2ce8; D-188,
chat:phaedrus/t3624u). One `scripts/train.py` state table owns verification,
backend-first promotion and version-pointer recovery. The small
`scripts/release-on-boat` adapter is not another release controller: it only
selects, creates, invokes, collects and deletes. No Actions or standing build
host participates.

## Table service

Table runs behind the web Worker's private TABLE service binding. Its only public entry is the web Worker's /api/table. A dedicated Worker owns the room namespace so the web Worker never crosses a Durable Object migration on rollback. A room expires after six hours. Never delete its namespace on rollback.

For a change to web/table.mjs, web/wrangler.table.json, src/table or the vendored Parlor core, build and verify the room Worker before promoting the web Worker. Run both environments together for local proof with `bun x wrangler dev --local -c .release/wrangler.json -c web/wrangler.table.json`. Check host creation, guest join, hidden choices, simultaneous reveal, recovery and rematch. The preview and staging bindings name their own environments. Never bind them to live rooms.

Package the room Worker with a credential-free `bun x wrangler deploy --config web/wrangler.table.json --dry-run --outdir <stage>`. Promote only the verified bundle, using the same configuration with main set to the emitted module and no_bundle enabled. Keep the room protocol compatible with the prior web client. Read back the serving version before the web release. A failed web launch can restore its prior version while the private service stays in place. Later changes to the room service can restore its previous compatible version without moving the web pointer.

## Scheduler and environment

Run the launcher from Hopper's machine, in a trusted checkout with GitHub read
access and Boat CLI authentication. Its local Python 3 uses only the standard
library. The configured `mis-factory-worker` environment must have Python 3,
Git, Node 24, Bun, Rust with wasm32-unknown-unknown, worker-build, and a trusted
Wrangler installation on PATH matching this repository's `bun.lock`. Wrangler
must be outside the candidate checkout. Provision that environment separately;
the launcher does not list environments or provision credentials. It must contain
**no production credentials**. There is no Docker build, image, cgroup or host
mount/tool-path configuration. The fresh sandbox itself is the isolation boundary.

Install the reviewed repo at `/home/hopper/chrondle` and provide an existing local
0600 regular file at `/home/hopper/.config/chrondle/release.env`. Do not put it in
the repository or evidence directory. Its literal `KEY=value` format has exactly
these names (no quotes, shell expansion or multiline values):

- `CLOUDFLARE_API_TOKEN`
- `CF_ACCESS_CLIENT_ID`
- `CF_ACCESS_CLIENT_SECRET`

Group/other access, symlinks, missing or duplicate fields are refused. No values
are printed or put in command arguments. The local scheduler reads this file for
the read-only serving annotation query; it is transferred to the sandbox via SSH
stdin, with umask 077, **only after verification succeeds**. Promotion opens it
only after validating the verified receipt and staged hashes. No compiler or
candidate build hook runs during promotion. The file is outside source/state;
only the API token reaches trusted Wrangler, and Access fields reach only backup.

Exact launcher invocation:

```sh
/home/hopper/chrondle/scripts/release-on-boat \
  --credentials /home/hopper/.config/chrondle/release.env \
  --evidence /home/hopper/chrondle-release-evidence
```

Exact crontab on Hopper's machine (UTC; cron's wrapper delivers stderr):

```cron
*/30 * * * * /home/hopper/chrondle/scripts/release-on-boat --credentials /home/hopper/.config/chrondle/release.env --evidence /home/hopper/chrondle-release-evidence
0 0,12 * * * /home/hopper/chrondle/scripts/release-on-boat --mode full --credentials /home/hopper/.config/chrondle/release.env --evidence /home/hopper/chrondle-release-evidence
```

Full ticks verify even unchanged trunk; they never transfer credentials or promote
and do not hold later fast releases. A local advisory lock serializes launcher
ticks. Keep cron disabled until reviewed operational cutover.

## Two invocations, one train

The launcher reads one immutable master SHA, then asks `train.py --phase status`
for the source annotation of the current 100% production web version. If equal,
a fast tick exits 0 quietly without creating a sandbox. **Production's serving
annotation is the last-promoted authority**, never local receipts.

For a moved head it creates a sandbox with:

```sh
boat --no-update new --environment mis-factory-worker --json
```

It clones the repo, checks out that exact SHA (not a later moving head), then runs:

```sh
python3 /home/user/chrondle-candidate/scripts/train.py --phase verify \
  --repo /home/user/chrondle-candidate --home /home/user/chrondle-release \
  --sha <selected-40-character-sha> --mode fast
```

This invocation is credential-free. Build commands get an explicit environment
allowlist plus public `web/production.json` compiler values. They run directly in
the sandbox: checks, web build, route/discovery tests, package verification, and
backend module generation plus Wrangler's production dry-run. Both bundles are
staged as regular files with trusted config and SHA256 manifests in the per-run
`events.jsonl`. Verification ends in `VERIFIED`, not promoted or DONE.

Only after exit 0, the launcher writes `/home/user/chrondle-release.env`, then runs:

```sh
python3 /home/user/chrondle-candidate/scripts/train.py --phase promote \
  --repo /home/user/chrondle-candidate --home /home/user/chrondle-release \
  --sha <same-selected-sha> --mode fast \
  --credentials /home/user/chrondle-release.env
```

Promotion requires an unused fast VERIFIED receipt for that SHA and matching
staged hashes before reading credentials; it never rebuilds. Its preflight reads
production again (including ancestry and the actual backend-origin contract), so
the scheduler's earlier status query is not the release baseline. Source changes
under `backend/` or `convex/` relative to the serving source trigger:

1. `BACKING_UP`: POST `https://chrondle-backend.mistystep.io/_backend/admin/backup`
   with Cloudflare Access service-token headers; fsync the returned key to events.
2. Record the backend's current 100% provider version/source, then
   `BACKEND_DEPLOYING`: deploy the staged frozen bundle with trusted Wrangler from
   `backend/`, `deploy --env production --var REVISION:<sha>`.
3. Verify provider identity and `/_backend/version`, reaching `BACKEND_VERIFIED`.
4. `PROMOTING`: deploy the verified web bundle; read back all three hosts,
   discovery, Classic, denied billing requests, and the backend revision again.

Web-only releases do not deploy or restore the backend. Backend deployment runs
no build hook and performs no dependency discovery with credentials.

## Recovery and evidence

Any failure from backend deployment onward, including ambiguous deploy failures,
attempts both prior provider version pointers independently. Unchanged pointers
need no write; an unreadable pointer cannot suppress a restore attempt. Both
pointers and serving revisions are read back. A release remains red even after
successful recovery. **Data is never restored automatically**: the pre-deploy
backup key is the manual data recovery point.

The launcher collects `events.jsonl` and `train.log` independently into a private
per-run directory under the local evidence root, then deletes the sandbox in a
`finally` cleanup on success, failure or handled signal. Collection failure still
attempts deletion; deletion failure is red. Local `launcher.log` records command
diagnostics, and `sandbox-id` identifies cleanup failures for operator repair.
There is no surviving local release status file, only evidence.

The launcher emits one bounded failure line containing repo, SHA, phase, evidence
path and backup key if collected. No raw production bodies or credentials enter
that report. Preserve evidence through the operator's retention policy. SIGKILL,
platform outages, failed deletion or lost create responses still require operator
cleanup; CLI creation has a finite platform TTL as a final resource bound.

Do not equate mock tests or dry-runs with operational proof. Real creation/SSH,
provisioned environment tool versions, credential transfer, promotion, rollback,
cron execution and failure delivery must be verified during reviewed cutover.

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

Deploy a changed private press or print reader before web activation. The
release train checks the production secret binding, schedule and a completed
scheduled Nano Banana 3 receipt in the private bucket. Promotion needs read
access to the press settings, schedules, state and ledger. The API key itself
stays on the private press. Wait for a successful scheduled publication on
first installation. Do not bypass the check to publish a web build. A failed
check leaves the serving game in place while the private job is repaired.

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
