# Event operations

1. As an operator, I can update event metadata and manually run year-event generation or metadata backfill using my authenticated admin identity.
2. Anonymous callers and signed-in players without the admin role cannot perform these operations. Rejection happens before reading backfill work, changing metadata, or starting a paid generation request. Caller-supplied user IDs or role arguments do not grant access.
3. Operational scripts authenticate with the same operator identity as the admin interface. Missing credentials fail before doing work. Metadata backfill uses the server's shared backfill pipeline, not a separate client-side paid path.
4. Scheduled internal generation and backfill continue without a player identity.
5. Manual single-year and bulk generation have no dry-run mode. Supplying `--dry-run` is rejected before any network request, provider charge or server write; ordinary authorized invocations retain their generation behavior.
