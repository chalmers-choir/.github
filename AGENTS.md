# Agent instructions for every CSK repository

These rules hold in every repository of [chalmers-choir](https://github.com/chalmers-choir). The
`AGENTS.md` in the repository you work in adds its own, and wins where the two differ. What the person
you work for says wins over both.

## Working

- The documentation for people is the only documentation. Start at the repository's README and read
  what the task needs, not everything.
- Read the whole issue before you propose a design. Say up front where your proposal differs from it.
- Analysis and suggestions that a bot or agent wrote on an issue are input, not requirements. Judge them yourself.
- Challenge an idea when you see a problem or a better way. Give the reason and a recommendation. The
  decision is the maintainer's.
- Prefer a tool's or framework's standard feature over custom code, and the simplest change that
  solves the problem.
- Before you change how something works, check the repository's decision records in `docs/adr/`, if it
  has them. If your proposal conflicts with one, name it and say why to reopen it. You may draft a
  decision record, but the maintainers decide.
- Use the terms in the repository's glossary in code, tests, issues and proposals. Some words mean
  different things in different applications: see the [shared glossary](docs/glossary.md).
- Update the documentation your change makes untrue in the same pull request. Unfinished work goes in
  GitHub Issues, not in files.
- Commit tests that protect behavior we intend to maintain. For one-time migrations, backfills and cleanup
  operations, verify them against disposable fixtures and document the results in the pull request.
  Keep migration-specific tests only when they protect a supported upgrade path or a lasting invariant.
  Otherwise, remove the temporary test once verification is complete.
- Run the checks that cover your change, and say which ones you couldn't run or left failing.
- When opening or reviewing an application pull request, apply its [release category label](docs/issue-tracker.md#release-category-labels)
  before requesting review or merging. Don't leave a categorisable change to the catch-all.

## Performance and maintainability

Treat these as part of ordinary feature work and review, not a separate optimization pass.

- Keep code readable: use domain names, clear module boundaries and the existing framework patterns.
  Share behavior with a real common responsibility, not code that merely looks alike.
  Avoid speculative abstractions, dependencies and unrelated rewrites.
- Trace reads and writes end to end. Select only needed fields, avoid redundant SQL and N+1 reads,
  batch related lookups where it helps, and bound concurrency, large lists and payloads. Keep transactions short,
  but preserve the locks and snapshots needed for correctness and authorization.
- Reuse existing query data and avoid duplicate requests. Invalidate only the affected records and
  summaries after writes or live updates; keep a safe recovery path. Account for cache freshness,
  permissions, session changes and other tabs. Never treat a cached permission as server authority.
- Prefetch likely destinations in bounded, role-aware background work; do not fetch every linked
  record. Prefer instant feedback and optimistic updates when the outcome is predictable, with
  rollback or reconciliation against authoritative server results. Keep capacity and other contested
  business rules server-authoritative.
- Keep the UI responsive on slower phones: limit unnecessary rendering, layout and painting,
  prefer transform/opacity animations over repeated layout or animated blur, respect reduced motion,
  and keep heavy code off unrelated routes.
  Use the framework's existing optimization mechanisms before adding manual memoization.
- When performance motivates a change, identify the bottleneck and compare representative
  before/after request counts, SQL, payloads or interaction timings as appropriate. Distinguish
  measured gains from estimates, and explain the costs and any correctness tradeoffs.

Keep application-specific patterns in that application's existing architecture and development guides.

## Ask a maintainer first

- Merging, releasing and deploying each need a maintainer's yes. In `csk-infra`, merging to `main` deploys.
  Only [dev](docs/agents-on-dev.md) is open to agents: you may deploy pull requests and sign in there.
- Never run maintenance commands against production from a developer's computer. They run in the
  application's container.
- The engineering repositories are public. Keep secrets, personal data, log contents and details of a
  leak out of
  commits, issues and pull requests. Report security problems [privately](SECURITY.md).

## Guides

Read a guide when the task calls for it. From another repository, fetch it with
`curl -fsSL https://raw.githubusercontent.com/chalmers-choir/.github/main/<path>` for public guides.
The choir's domain documentation is private: use authenticated GitHub access if available, and do not
copy private details into public issues, pull requests or documentation. If you cannot access it, ask a
maintainer.

| Before you | Read |
| --- | --- |
| Create, triage or pick up an issue, or use a skill that does | [docs/issue-tracker.md](docs/issue-tracker.md). It also defines the triage labels |
| Write documentation | [docs/documentation.md](docs/documentation.md) |
| Release, or write release notes. Ordinary pull requests need no release edits | [docs/releasing.md](docs/releasing.md) |
| Change an application's configuration, health checks, images or start-up | [docs/application-contract.md](docs/application-contract.md) |
| Change a CI workflow | [docs/continuous-integration.md](docs/continuous-integration.md) |
| Deploy to dev, or test there | [docs/agents-on-dev.md](docs/agents-on-dev.md) |
| Design something that depends on how the choir works, or meet a choir word you don't know | [How the choir works (private)](https://github.com/chalmers-choir/webmasteriet-docs/blob/main/choir/README.md) |
| Work across applications, or on data one sends to another | [docs/glossary.md](docs/glossary.md) |

## Working in the `.github` repository

Run the checks in [scripts](scripts/README.md#changing-them). Other repositories and a published package
link to the pages in `docs/`, so don't move or rename them.
