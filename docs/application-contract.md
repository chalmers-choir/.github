# Runtime contract

Build once on linux/amd64 with APP_VERSION, keep the value inside the artifact
and report it as version from GET /api/health. Return status ok and HTTP 200 only
when the database responds. Serve build-version.txt for separately deployed SPAs.
Check both surfaces during rollouts. Select announcements by the loaded bundle's
version. When environment is unavailable hide candidates.

Compose assigns ENVIRONMENT at runtime (development, test, preview, staging or
production). Keep production safeguards in staging and use NODE_ENV=production
for both. Return only safe configuration to browsers. Migrations run from the
same digest via bun run db:migrate before the application starts.

Log to stdout and stderr, never to files. Logs should be one JSON object per line with
at least time, level and msg. Existing plain-text logs are fine until an app adopts
structured logging. Never log passwords, tokens, cookies, presigned URLs or personal data.
Collection and retention belong to
[csk-infra](https://github.com/chalmers-choir/csk-infra/issues/80), not the app.

An API used by other apps must publish an OpenAPI document. For an app's own frontend,
OpenAPI and a generated client are optional. Shared TypeScript types are enough if the
compiler checks both sides and the API validates its input.
