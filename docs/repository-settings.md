# Repository settings

Every public repository has the same protection, merge settings and code owners. They are defined here and
applied with a script, so that a change is reviewed like code. Merging a change here does not apply it.

## The rules

| Setting | Rule |
| --- | --- |
| Default branch, and [hotfix branches](hotfixes.md) such as `release/0.8` | Changed only through pull requests, with every conversation resolved. Can't be deleted or force-pushed, and keeps a linear history |
| Review | One approval from a code owner, given again after new commits. A repository admin can merge a pull request without it |
| Code owners | [`@chalmers-choir/webmasters-active`](https://github.com/orgs/chalmers-choir/teams/webmasters-active) owns everything |
| Merging | Squash or rebase. Merged branches are deleted, and auto-merge is off |
| Release tags | Anyone with write access can create one. Nobody can change or delete it |

csk-infra differs. Its deployment bot merges its own pull requests, so reviews aren't required and only
squash merging is allowed.

[`repositories.json`](../scripts/repository-management/repositories.json) lists the repositories and their exceptions:

| Key | Meaning |
| --- | --- |
| `review`, `rebase` | `false` turns off required review or rebase merging |
| `tags` | Release tags to protect in addition to `v*` |
| `adopt` | The ID of an older ruleset that the script takes over |

## Changing the settings

You need [Bun](https://bun.sh), git, and the GitHub CLI signed in as an admin of the repositories. Run the
commands from the root of this repository, on an updated `main`.

1. Change `repositories.json` for one repository, or `rulesets.ts` beside it for all of them, and
   get the pull request merged.
2. Preview. This changes nothing. Leave out `--repo` to see every repository.

   ```sh
   bun run settings --repo csk-hub
   ```

3. Apply what you saw, then check it:

   ```sh
   bun run settings --apply --repo csk-hub
   bun run settings --check --repo csk-hub
   ```

If applying fails halfway, some settings have changed. Preview again and rerun it. To go back, revert the
change here and apply again.

The script manages the rulesets *Choir branch*, *Choir review* and *Choir releases* and replaces
everything in them, so put other rules in a ruleset of their own. It lists those as `Unmanaged` and leaves
them alone. A ruleset that is no longer wanted must be deleted by hand.

`--check` exits with 1 if something differs from the rules, and with 2 if it couldn't check everything.
Nothing runs it automatically. Run it now and then, and when handing over to new webmasters.

## Adding a repository

1. Add it to `repositories.json`, with `{}` if it needs no exceptions, and get that merged.
2. Give the team `webmasters-active` write access to the repository.
3. Preview as above, then open the pull request that adds the code owners, and merge it:

   ```sh
   bun run settings --owners-pr --repo <repository>
   ```

4. Apply and check the settings as above.
5. Set the [required checks](#required-checks).

## Required checks

Each repository decides which checks must pass, in a ruleset called *Repository CI* under **Settings →
Rules → Rulesets**. The script doesn't manage it.

To create it, add an active branch ruleset for the default branch, with no bypass, and require the checks
from GitHub Actions. Choose only jobs that run on every pull request, including those that change only
documentation. A required job that never starts blocks merging.

| Repository | Requires |
| --- | --- |
| Applications | `ci / CI gate`, from the [shared CI workflow](continuous-integration.md), and any check of their own |
| csk-infra | `stacks`, on an up-to-date branch. The deployment bot waits for it |
| This repository | `test` |

To rename a required job:

1. Open a pull request where the new job runs beside the old one.
2. When the new one has passed, require it, and stop requiring the old one.
3. Remove the old job.
