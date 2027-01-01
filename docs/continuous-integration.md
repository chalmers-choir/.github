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

## Optional release preflight

For applications where the maintainer has agreed to avoid repeating CI on ordinary non-release merges,
[`app-release-preflight.yml`](../.github/workflows/app-release-preflight.yml) is a read-only check before the
caller starts CI on a branch push. It only skips repeat CI when the exact push has the same valid `VERSION`
as its previous commit and that version has an ancestral tag and a published GitHub Release. Version changes,
new branches, unclear history and incomplete releases keep the full checks. PR checks never change.

This opt-in trades merged-commit testing on non-release pushes for faster, cheaper ordinary merges. A PR's
checks may have run before another PR merged, so they do not prove that the new combined main tree is green.
Every release push still runs CI on that exact commit before publishing.

Keep the release planner on non-release pushes as well, so it still validates announcement history. In the
application release workflow, pin preflight and app-release to the same released commit and wire the jobs
as follows; keep the existing release permissions, secrets and image/migration inputs:

```yaml
jobs:
  preflight:
    if: github.event_name == 'push'
    uses: chalmers-choir/.github/.github/workflows/app-release-preflight.yml@<commit SHA> # <version>

  checks:
    needs: preflight
    if: github.event_name == 'push' && needs.preflight.outputs.checks-required != 'false'
    uses: ./.github/workflows/ci.yml

  release:
    needs: [preflight, checks]
    if: >-
      !cancelled() && (github.event_name == 'pull_request' ||
      (needs.preflight.result == 'success' &&
      (needs.checks.result == 'success' ||
      (needs.preflight.outputs.checks-required == 'false' && needs.checks.result == 'skipped'))))
    uses: chalmers-choir/.github/.github/workflows/app-release.yml@<commit SHA> # <version>
    with:
      allow-publish: ${{ needs.checks.result == 'success' }}
      # Keep the existing migrations and images inputs.
```

The caller runs its whole CI workflow on a release push, including any extra jobs such as Garage integration
or release-image tests. Only successful checks permit publishing; if the planner detects a version change on
a validation-only push, it fails before tagging. A failed/cancelled preflight never permits a release, and the
required PR CI and Release checks retain their names. A failed release still follows
[release recovery](release-recovery.md). Existing callers retain full push CI until they opt in.
