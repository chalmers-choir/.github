# Application contract

What every deployed CSK application must do, so that one set of workflows, deployment scripts and
operating instructions works for all of them. It covers how an application behaves, not which
framework it uses. [csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/README.md)
relies on it to deploy and check applications, and
[csk-shared](https://github.com/chalmers-choir/csk-shared) has packages that implement parts of it.

**MUST** is required. **SHOULD** is expected unless the application documents why it differs.
**MAY** is optional.

## Build and version

- An application MUST build once, for linux/amd64, and run the same image in every environment.
- `APP_VERSION` is a build argument. The image MUST keep the value and report it even if the
  environment sets another, so a deployment can be checked against what is really running.
- A separately deployed web frontend MUST serve its own version as `/build-version.txt`. The API and
  the web image can be on different versions during a rollout.
- Release announcements MUST be chosen by the version of the bundle the browser has loaded, and
  prereleases hidden when the environment is unknown.

## Configuration

Applications read configuration from environment variables. When an application has one of these
settings, it MUST use this name:

| Variable | Meaning |
| --- | --- |
| `ENVIRONMENT` | Deployment tier: `development` (shared DEV), `staging` or `production`. Set by Compose; local test runners may use `test` |
| `NODE_ENV` | Bun/Node framework runtime mode, not the deployment tier |
| `APP_ORIGIN` | Public origin, such as `https://bookie.chalmerssangkor.se`, without a trailing slash |
| `PORT` | Port the server listens on |
| `LOG_LEVEL` | Lowest level to log, see [Logging](#logging) |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | [File storage](storage.md) |
| `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Hub Login Client credentials |
| `API_CLIENT_ID`, `API_CLIENT_SECRET` | Independent Hub Service Client credentials for outgoing machine calls |
| `HUB_ISSUER` | Explicit issuer for third-party or isolated local configuration; first-party deployments derive it from their tier |
| `COOKIE_SECRET` | Separate random secret for sign-in transaction and session cookies |
| `EMAIL_MODE` | `smtp` sends email, `log` only logs that it would have. Defaults to `log` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` | Outgoing email |
| `TRUSTED_PROXIES` | Networks whose forwarded client address is believed |

- Other variables SHOULD be named after what they configure, without the application's name.
  Use the same names in infrastructure stack settings and the application wherever possible.
- Shared capability packages SHOULD read and validate their own settings; application code declares
  the capability and its domain-specific policy, rather than translating individual environment variables.
- Every deployed Bun/Node server image MUST run with `NODE_ENV=production`, including shared DEV.
  Use `ENVIRONMENT` for environment-specific settings, origins, badges and release announcements.
  Pull request previews run on shared DEV; they are not a separate deployment tier.
- Local development and tests may use development/test runtime modes. Local-only authentication and
  disposable fixtures MUST have explicit local safeguards; `ENVIRONMENT=development` alone does not
  identify a local process or authorize a bypass.
- Configuration MUST be validated at startup. Treat an empty value as unset, since Compose passes
  unset variables that way. An error names the variable and never prints its value.
- An application SHOULD refuse to start on an invalid value or a half-configured feature, such as
  a client ID without its secret. A feature that is not configured at all is off.
- A missing variable MUST NOT fall back to a production address or credential. Otherwise a
  mistake in staging reaches real data.
- Every variable MUST be listed in the root `.env.example`.
- Secrets MUST NOT be committed, built into an image or sent to a browser.

[csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/environment.md) describes how
to add, change or remove a variable in a deployment.

## Sign-in and sessions

These rules apply to applications that sign in through Hub as OIDC Login Clients. Hub's own session
policy is separate. Use the application's approved roles and local or emergency sign-in rules.

- Use OIDC discovery for the configured issuer and authorization code flow with PKCE, state and
  nonce. Validate the issuer, audience, ID token signature and claims before trusting identity.
  UserInfo must belong to that identity. Keep any fail-closed, reduced-privilege fallback documented.
- An app MUST use a separate randomly generated `COOKIE_SECRET` of at least 32 characters, distinct
  from `OIDC_CLIENT_SECRET`. Validate complete sign-in configuration before enabling the feature.
  Never use the client secret to sign a cookie, derive a session key or encrypt stored data.
- Database-backed apps MUST use an opaque, cryptographically random session token, store only its
  digest in their own database, and enforce expiry on the server. Local logout MUST revoke the
  server session. A database-less app MAY use an authenticated cookie session; document that early
  individual revocation isn't available without server state.
- Sessions MUST have a 12-hour absolute lifetime from sign-in unless an application records a
  justified exception. Login transactions expire within 10 minutes and are single-use.
- Authentication cookies MUST be HttpOnly, SameSite=Lax, Path=/ and host-only. In deployed HTTPS
  environments they MUST be Secure and use the `__Host-` prefix, followed by the repository name and
  `_session` or `_login`; loopback development can omit the prefix and Secure. Use separate
  purpose-bound signing keys derived from the cookie secret. Reject invalid or expired cookies.
- Session records for Hub Login Clients MUST store the verified issuer and subject, and session
  ID (`sid`) when present. A valid back-channel logout token ends only matching sessions. Validate
  signature, issuer, audience, issuance time, event type and token ID; require `sub` or `sid`, reject
  `nonce`, and make replay harmless. Role changes in Hub end the affected person's application
  sessions without ending their Hub session. Signing in again obtains current roles. A cookie-only
  application (currently CSK Ops) is excluded from back-channel revocation unless server state is added.
- Log successful sign-in and logout as audit events; log failures as short reason codes without
  credentials, tokens, cookies, callback parameters or personal data. Preserve each app's authorization
  rules, emergency access, Bookie's volunteer and bearer-token flows, and Klokkylen's encrypted Hub-token
  handling. Do not extend admin privileges until its role-change revocation path is verified.

Use `@chalmers-choir/auth` with `@chalmers-choir/runtime` for the sign-in/session capability.
First-party applications derive the exact Hub issuer from the validated deployed runtime;
local and independent third-party integrations use explicit issuer configuration. Resolving an issuer
alone MUST NOT enable optional sign-in. Verify sign-in, expiry, logout,
role changes and invalid tokens on DEV or staging before releasing any adopting application. Deploy
the separate cookie secret first, and keep local-only authentication disabled outside local development.

## Service API access

- An app that signs users in and makes machine API calls MUST use separate Login and Service Clients,
  with independent credential pairs. Never fall back to Login Client credentials for machine calls.
- Use `@chalmers-choir/api` to acquire/cache machine tokens and verify inbound API access. First-party
  clients derive the target origin and Hub issuer from the target tier. A receiver needs its own
  validated origin and an explicit scope, not another client secret or caller ID allowlist.
- Verify exact issuer, audience, signature, token kind, expiry and required scope before authorization;
  the application owns the business permission and operation. Delegated user calls use the Login
  Client and an authorized user token, not a Service Client identity.
- Ops deliberately targets multiple tiers: its independent credential map must remain scoped to each
  target environment, with production writes limited to production Ops.

## Local development

`bun install`, the environment file if the application needs one, and `bun run dev` SHOULD be all it takes
to run an application from a fresh clone. `dev` starts the services it needs in Docker, applies migrations
and adds the data needed to sign in.

Each application has its own ports, so they can all run at once:

| Application | Open | API |
| --- | --- | --- |
| Hub | <http://localhost:3000> | 3101 |
| Website | <http://127.0.0.1:3001> | |
| Utantill | <http://127.0.0.1:5173> | 4174 |
| Bookie | <http://127.0.0.1:5174> | 3102 |
| Klokkylen | <http://127.0.0.1:5175> | 3103 |
| CSK Ops | <http://127.0.0.1:5176> | 3104 |

A new application MUST take ports that are free in this table.

## Health

`GET /api/health` tells the deployment check which version is running and whether it works.

| | Database answers | Database does not answer |
| --- | --- | --- |
| Status | 200 | 503 |
| `status` | `ok` | `unavailable` |
| `version` | `APP_VERSION` | `APP_VERSION` |
| `environment` | `ENVIRONMENT` | `ENVIRONMENT` |

- The response MUST be JSON with these fields, sent with `Cache-Control: no-store`, and available
  without signing in. It MUST NOT explain a failure. Log the reason instead.
- It MUST query the database, and SHOULD answer within 3 seconds even when the database hangs.
- It SHOULD NOT depend on Hub, email or another application. Their outage does not mean this one
  needs a rollback.
- The image MUST define its own `HEALTHCHECK` on this endpoint, with a start period long enough for
  a normal start.

## Feature checks

A deployed application with feature diagnostics MUST expose its read-only checks to
[CSK Ops](https://github.com/chalmers-choir/csk-ops) at `GET /api/ops/feature-health`.
Require a verified service token for the application's diagnostics read scope and audience.
Return the application identity, environment, serving version and the current observations.
Ops requests these every five minutes, logs complete rounds and the source status, and
[Grafana alerts](https://github.com/chalmers-choir/csk-infra/blob/main/docs/observability.md#alerts)
read those reports. Do not run a second periodic feature-check reporter. Keep any temporary
[rollout exceptions](https://github.com/chalmers-choir/csk-infra/blob/main/docs/observability.md#health)
until their replacement has been verified.

Use `@chalmers-choir/maintenance/checks` for the per-feature runner, with the shared ordinary
and SMTP cache policies. A check MUST preserve the actual observation time when reusing a
result. Reuse is per process and per feature, not a schedule or a guarantee that the feature
is currently available. Ops uses the result's declared reuse duration to evaluate freshness
independently of how recently it collected a complete round.

| Field | Present | Value |
| --- | --- | --- |
| `feature` | Always | Fixed name, such as `email`. `database` and `public-address` are the same in every application |
| `state` | Always | `ok`, `failed`, or `off` when the feature is not configured |
| `checkedAt` | Always | UTC timestamp of the actual observation; unchanged when reused |
| `reuseMs` | Always | How long this result may be reused, in milliseconds (zero when not reused) |
| `durationMs` | When it was checked | Whole milliseconds |
| `reason` | When it failed | Safe reason code. Never an error message, address or setting |

- `public-address` fetches the application's own `/api/health` through `APP_ORIGIN`.
- A check MUST NOT change anything, send a message or create a payment.
- A failed check MUST NOT affect `/api/health`.

## Logging

Applications write logs. Infrastructure
[collects and keeps them](https://github.com/chalmers-choir/csk-infra/blob/main/docs/observability.md).
An application MUST log to stdout, never to files, and SHOULD use the shared logging package instead of its own.

Each entry MUST be one flat JSON object on one line:

| Field | Present | Value |
| --- | --- | --- |
| `time` | Always | ISO 8601 in UTC |
| `level` | Always | `trace`, `debug`, `info`, `warn`, `error` or `fatal`, as a word |
| `msg` | Always | Constant text, such as `auth.signed_in`. Values go in fields of their own |
| `service` | Always | Repository name, such as `csk-hub` |
| `version` | Always | `APP_VERSION` |
| `environment` | When set | `ENVIRONMENT` |
| `requestId` | While handling a request | The request's ID |
| `durationMs` | When something is timed | Whole milliseconds |
| `err` | On errors | `type`, `message`, `code`, `stack` and `cause` |
| `audit` | On audit events | `true` |

```json
{"time":"2026-12-20T10:30:00.000Z","level":"info","msg":"request.completed","service":"csk-hub","version":"1.8.2","environment":"production","requestId":"a7f3c2","method":"GET","route":"/api/groups/:id","status":200,"durationMs":24}
```

- **Levels.** `info` is normal events, `warn` is unexpected but handled, `error` is a failed
  operation and `fatal` means the application cannot continue. `LOG_LEVEL` defaults to `debug` in
  development and staging, and to `info` elsewhere.
- **Audit events** record who did what, such as a sign-in, a changed permission or a refund. They are
  `info` entries with `audit: true`, and `LOG_LEVEL` MUST NOT silence them.
- **Requests.** Log one entry when a request finishes, with `method`, `route`, `status` and
  `durationMs`. `route` is the registered pattern, never the URL, because URLs can carry tokens.
  Leave out successful health checks and event streams.
- **Request IDs.** Return the ID as `X-Request-ID`. Keep an incoming one if it matches
  `^[A-Za-z0-9_-]{1,64}$`, otherwise make a new one. Send it along when calling another CSK
  application, so one action can be followed through both.
- **Private data.** Logs MUST NOT contain passwords, tokens, cookies, authorization headers,
  presigned URLs, email contents or personal data. Log an ID instead of a name or an address.
  Database errors MUST lose their message, also in `stack` and `cause`, because it can contain the
  values from the query.

Output from before the logger has started, such as a crash at startup, MAY be plain text on stderr.
So MAY logs from software CSK did not write, such as Caddy and PostgreSQL.

## Database migrations

- `bun run db:migrate` MUST apply pending migrations from the same image as the application, then
  exit. It exits with an error if a migration fails.
- It MUST be safe to run again, and MUST need no configuration except `DATABASE_URL`, which then
  names the role that owns the schema. The application itself runs with a role that cannot change it.

## Running and stopping

- The image MUST start the application by default, so that a deployment supplies only
  configuration.
- It MUST finish the requests in progress and exit on `SIGTERM`.
- It SHOULD NOT run as root.
- Files that must survive a deployment MUST be kept outside the container.

## Commands

Each repository decides how it is checked. The names are shared, so that a person or a shared
workflow can check any application without knowing it. These MUST work from the repository root
after `bun install --frozen-lockfile`, without a `.env` file except for `dev`:

| Command | What it does |
| --- | --- |
| `bun run dev` | Runs the application locally |
| `bun run build` | Makes the production build |
| `bun run format` | Formats the files |
| `bun run format:check` | Fails if a file is not formatted |
| `bun run lint` | Fails on lint errors and warnings |
| `bun run typecheck` | Checks types in the whole repository |
| `bun run test:unit` | Tests that need no other service |

These MUST have these names if the application has something for them to do:

| Command | What it does |
| --- | --- |
| `bun run test:integration` | Tests that need a database or another service |
| `bun run test:e2e` | Browser tests of user journeys |
| `bun run check:generated` | Fails if generated files, such as an API client, are out of date |
| `bun run db:generate` | Creates a migration from the schema |
| `bun run db:check` | Fails if the committed migrations are inconsistent |

- `packageManager` in the root `package.json` MUST name the exact Bun version.
- Checks MUST exit with an error when they fail, and MUST NOT change committed files.
- Tests that need PostgreSQL MUST either start a disposable server or read its address from
  `TEST_DATABASE_URL`, which names a local server and a role that may create databases. They create
  their own database there and never touch the one in `DATABASE_URL`.
- Tests MUST fail, not skip, when a service they need is missing.
- `test:e2e` MUST build and start what it tests, and leave Playwright's traces in a `test-results`
  directory. To split it across machines, it MUST pass `--shard` on to Playwright.

The shared [CI workflow](continuous-integration.md) runs the checks on every pull request.

## APIs

An API used by other applications MUST publish an OpenAPI document. For an application's own frontend,
OpenAPI and a generated client are optional. Shared TypeScript types are enough if the compiler
checks both sides and the API validates its input.

## Shared workflows

Repositories MUST call the workflows in this repository by full commit SHA, as
[Workflow versions](workflow-versions.md) describes.

## Changing the contract

A change here can affect every application. Agree on it in a pull request to this repository, then
make the applications follow it, and add an automatic check last. To rename a variable, first release
an application that accepts both names, then change csk-infra, then remove the old name.
