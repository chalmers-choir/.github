# Continuous integration

Every application runs the same checks through one shared workflow,
[`app-ci.yml`](../.github/workflows/app-ci.yml). It runs the
[commands in the application contract](application-contract.md#commands), so the application decides
what each check does.

CI installs the application's pinned Bun version from `packageManager`, and Node.js 26 LTS
for Node-based tooling. The production application runtime still follows its own deployment image.

## Setting it up

1. Give the application the commands in the contract.
   For applications with files, include the [Garage integration tests](storage.md#testing).
2. Copy [the starter](../workflow-templates/ci.yml) to `.github/workflows/ci.yml` and choose a
   [workflow version](workflow-versions.md).
3. Set the inputs. Everything is off by default.

   | Input | Turn it on when the application |
   | --- | --- |
   | `integration` | has `test:integration` |
   | `e2e` | has `test:e2e` |
   | `e2e-shards` | waits longest for its browser tests. Give the number of machines to split them across, up to 4 |
   | `redis` | needs Redis in those tests |
   | `audit` | has no known vulnerable dependencies, and should stay that way |
   | `playwright-directory` | has Playwright in a workspace, such as `apps/web` |

4. Open a pull request. When it passes, require the check `ci / CI gate`, as
   [Required checks](repository-settings.md#required-checks) describes.

Keep the job name `ci`, since it is part of the name of the required check. Checks that only one
application needs go in jobs of their own in the same file, and are required separately.

## What runs

| Job | What it runs |
| --- | --- |
| Checks | `format:check`, `lint`, `typecheck`, `test:unit`, `db:check` and `check:generated`, then [actionlint](https://github.com/rhysd/actionlint) on the workflows. Fails if a check changed a committed file |
| Build | `build` |
| Integration tests | `test:integration`, with PostgreSQL in `TEST_DATABASE_URL` |
| Browser tests | `test:e2e`, with the same database. With `e2e-shards`, each machine runs its share. Traces of failed tests are kept for 7 days |
| Dependency audit | `bun audit` for every committed Bun lockfile, including independent tools, in pull requests only |
| CI gate | Fails unless every job that the inputs ask for passed |

A new commit cancels the run for the previous one in the same pull request. After merging, the release
workflow runs the same checks on the merged commit before it publishes anything.

Libraries, csk-infra and this repository have their own workflows, because there is only one of each.
