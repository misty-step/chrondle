# ADR 0003: Chrondle versions start with 0

- Status: Accepted
- Date: 2026-12-23

## Context

IDENTITY.md and `intent/invite-is-turn-one-and-honest-v0.md` promise v0 until
retention and the invite loop are proven, but every release said 1.x.
semantic-release takes the highest version tag on master as the last release.
With the v1 tags in history it can only ever produce 1.x or higher, and on the
next `feat` or `fix` merge it would have published 1.26.0 over any v0 number.

## Decision

- 1.25.0 is followed by 0.26.0. Published tags and notes stay as they are.
- semantic-release and its workflow are removed. The change that ships a release
  writes its plain-language entry at the top of CHANGELOG.md and the same number
  in package.json. The release itself is tagged `v<version>` when it is published.
- While on v0, a feature raises the middle number and a fix raises the last one.
- `changelog.test.ts` fails when the two numbers differ or do not start with 0.
  Moving to 1.0.0 is Phaedrus's decision and changes that test.

Versions are read by position in CHANGELOG.md, not by size, so 0.26.0 is newest.

## The leftover v1.25.1

Merging #414 on 2026-12-23 made the old tool publish a v1.25.1 tag and GitHub
release. No player was given it: the site went from 1.25.0 to 0.26.0, and the
0.26.0 notes carry what it contained. It has no entry in CHANGELOG.md, so the
site, `/changelog` and `/api/health` cannot show it.

- Never choose the next version from tags or from GitHub's "latest" release;
  take it from package.json.
- GitHub picks "latest" by size, so v1.25.1 would keep that label. Publish with
  `gh release create v<version> --latest`, which sets it explicitly.
