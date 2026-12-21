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
