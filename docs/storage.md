# Application file storage

This extends the [application contract](application-contract.md). See the
[Garage runbook](https://github.com/chalmers-choir/csk-infra/blob/main/docs/storage.md)
for provisioning, disposable instances and paired recovery.

## Configuration

Applications MUST keep bytes in private Garage buckets isolated by application and environment.
PostgreSQL owns metadata, references and durable work records. Servers SHOULD use
`@chalmers-choir/storage` with Bun.S3Client and path-style requests. At startup they MUST require
nonempty `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`.
Reject mismatched environments. Check the deployment's expected endpoint and bucket and provision
a scoped key independently. A hostname alone cannot establish isolation. Never fall back to ambient
credentials or production defaults. Never log credentials, signed URLs or provider error bodies.

## Serving files

Clients SHOULD upload and download through the application API, including for public content.
The application MUST enforce authorization, ownership, file validation, request and decoded size
limits, response headers and caching. Stream bytes explicitly to avoid redirects.

For a demonstrated workload, maintainers MAY approve direct transfers in a reviewed application
decision record. Include measurements, owner, expiry or review date and retirement plan. Bind the
method and key, expire links quickly, constrain type and size, verify before publication and reclaim
temporary objects. Keep buckets private. Review exceptions when changing transport.

Keep routing and CORS until Klokkylen receipts and the
[website](https://github.com/chalmers-choir/chalmers-sangkor/issues/118) have migrated and outstanding
links expire. The website currently uses AWS SDK signed uploads up to 12 MiB. Preserve publication
and conditional API delivery. Utantill already serves immutable content-addressed source archives
through its API using native Bun. Evaluate package adoption separately.

## Replacing a file

1. Record durable intent before writing. Each version MUST use a fresh immutable key. Applications
   MAY share a content-addressed key if its bytes cannot change.
2. Write and verify bytes before committing the new reference. Atomically check the previous
   version, advance the reference and enqueue retirement. Keep old bytes on failure.
3. After an ambiguous commit, reconcile against durable state before retrying. Cleanup MUST exclude
   live references and unresolved writes under concurrency, respect the paired restore window and
   retry deletion idempotently. A failed request alone never proves an object is disposable.

Schema migrations MUST run with only `DATABASE_URL`. Move bytes separately with a resumable tool,
paired backups, verification and a rehearsed recovery procedure.

## Testing

Unit tests MAY inject a fake. Integration jobs MUST start disposable Garage with isolated credentials,
exercise real CRUD, denied access and outages, and fail when the fixture is unavailable. Never use
deployed storage. Add automated convention checks after adoption where reliable.

Applications MUST report read-only storage checks via `feature.checked`. Surface missing objects
and failed access without sensitive details. Keep `/api/health` and deployment rollback decisions
database-only. Cleanup backlog is a maintenance diagnostic, not a feature-health failure.

Run managed-file cleanup once at application startup, after dependencies are ready, without blocking
serving requests. Expose the same cleanup as a manual maintenance command. Keep cleanup bounded and
retryable; do not introduce periodic timers or a separate cleanup worker. Retired files become eligible
for deletion after their retention period; run manual cleanup between deployments when needed to meet
retention requirements.
