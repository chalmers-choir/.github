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
| [Required checks](#required-checks) | Must pass before merging, for admins too |
| Secrets | GitHub scans for them and refuses a push that contains one |
| Vulnerabilities | Can be [reported privately](https://docs.github.com/en/code-security/security-advisories) on each repository's **Security** tab |

csk-infra differs. Its deployment bot merges its own pull requests, so reviews aren't required and only
squash merging is allowed.

[`repositories.json`](../scripts/repository-management/repositories.json) lists the repositories and their exceptions:

| Key | Meaning |
| --- | --- |
| `review`, `rebase` | `false` turns off required review or rebase merging |
| `tags` | Release tags to protect in addition to `v*` |
| `checks` | The [required checks](#required-checks) |
| `upToDate` | `true` requires a branch to be up to date before merging |
| `homepage` | The address shown on the repository's page |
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

The script manages the rulesets *Choir branch*, *Choir review*, *Choir releases* and *Repository CI* and
replaces everything in them, so put other rules in a ruleset of their own. It lists those as `Unmanaged` and
leaves them alone. A ruleset that is no longer wanted must be deleted by hand.

`--check` exits with 1 if something differs from the rules, and with 2 if it couldn't check everything.
Nothing runs it automatically. Run it now and then, and when handing over to new webmasters.

## Adding a repository

1. Add it to `repositories.json` with its [required checks](#required-checks), and get that merged.
2. Give the team `webmasters-active` write access to the repository.
3. Preview as above, then open the pull request that adds the code owners, and merge it:

   ```sh
   bun run settings --owners-pr --repo <repository>
   ```

4. Apply and check the settings as above.

## Required checks

`checks` in `repositories.json` lists the jobs that must pass. Choose only jobs that run on every pull request,
including those that change only documentation. A required job that never starts blocks merging.

| Repository | Requires |
| --- | --- |
| Applications | `ci / CI gate`, from the [shared CI workflow](continuous-integration.md), `release / release`, from the [release workflow](releasing.md), and any check of their own |
| csk-infra | `stacks`, on an up-to-date branch. The deployment bot waits for it |
| csk-shared | `check` |
| This repository | `test` |

To rename a required job:

1. Open a pull request where the new job runs beside the old one.
2. When the new one has passed, put its name in `checks` instead of the old one, and apply the settings.
3. Remove the old job.
