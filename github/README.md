# GitHub settings

Use [CSK Hub](https://github.com/chalmers-choir/csk-hub) as the baseline for active public repositories. Review policy changes here. Merging this change does not apply settings.

- Protect the default branch from deletion and force pushes. Require linear history, PRs and resolved conversations. Allow squash and rebase, delete merged branches and leave auto-merge off. Keep existing squash message preferences.
- Require one approval including code owner review and dismiss stale approvals. Only repository admins can bypass this review ruleset through a PR. The branch and tag rules have no bypass.
- Replace Hub's two individual owners with `* @chalmers-choir/webmasters-active` and add the same file elsewhere. Keep Hub's local PR template. Other repos inherit the shared template unless they override it.
- Preserve squash-only merging on csk-infra. Defer review requirements for **all** infra PRs, including production changes, until staging automation can satisfy them independently.
- Protect v* tags and configured package tag patterns against updates and deletion. Creation remains open to writers.

## Repository CI

Each repository manages its own status checks in **Settings → Rules → Rulesets → Repository CI**. The shared script lists this separate ruleset as unmanaged. It does not audit, create or repair it. Keep CI rules out of the three shared rulesets because applying the baseline replaces their contents.

For a new repository, create an active branch ruleset targeting the default branch. Require the relevant GitHub Actions checks with no bypass. Choose jobs that run on every PR, including documentation changes. Avoid conditions that skip mandatory jobs. Applications that use the [shared CI workflow](../docs/continuous-integration.md) require `ci / CI gate`. This repository requires `test`. Infrastructure requires `stacks` on an up-to-date branch and its deployment bot waits for that job on the PR head.

When renaming a mandatory job, run the replacement alongside the old one on a PR. Verify the new check, add it to the local rule, then remove the old requirement before deleting the old job. No shared configuration edit is needed.

## Manual checks

Run `python3 scripts/github_settings.py --check` from an authenticated checkout when adding a repository, changing policy, investigating drift or handing over to new webmasters. Checks run only on demand. The command prints differences and exits with 0 for a match or 1 for drift. Resolve any access or API errors before relying on the report.

Review the preview before using `--apply` to restore managed settings. Run `--check` again to verify the result. Add unlisted repositories to `github/repositories.json` before managing them.

## Rollout

Use Python 3.10+, git and an authenticated GitHub CLI with repository admin access from a trusted checkout. Review the diff and get maintainer approval before any writes.

```sh
python3 scripts/github_settings.py
python3 scripts/github_settings.py --repo csk-hub
# After approval, open CODEOWNERS PRs and merge them through normal review.
python3 scripts/github_settings.py --owners-pr --repo csk-hub
# After merge, preview again, then apply and verify.
python3 scripts/github_settings.py --apply --repo csk-hub
python3 scripts/github_settings.py --check --repo csk-hub
```

Omit --repo for the full inventory. Writes require a visible team with write access. Apply also requires merged ownership files. The script adopts only the listed legacy IDs and manages rulesets named Choir branch, Choir review and Choir releases. Review their entire contents before adoption. Other rulesets are reported and left alone. Apply is sequential and can partially succeed. Preview again after a failure and rerun. Revert policy changes in Git and reapply to restore managed settings. Removed rulesets require manual cleanup.
