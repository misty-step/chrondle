# Safe production releases

1. A reviewed merge to master builds once on GitHub Actions with public settings. The tested bundles go to production after a check that master is still current.
2. When backend or Convex source differs from the serving backend, the release requires a backup and verifies the new backend before switching the website. A web-only release leaves the backend in place.
3. Check all three hosts for the exact revision, backend health and discovery. Check game entry and denied billing requests. Failed promotion or readback restores the prior versions independently, checks recovery and reports failure. Never roll back player data or change backend origins automatically. See [production releases](../docs/native-release.md).
