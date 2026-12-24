# Release a hotfix

For fixing production when the default branch already has changes that aren't ready for it. The examples
have `0.8.3` in production and `0.9.0-beta.1` on staging. Otherwise,
[release as usual](releasing-applications.md).

A hotfix is released from its own branch and goes to production. Staging keeps the test release and
shared dev isn't touched, so **nobody but you tries the hotfix before production**.

## Steps

1. **Create the branch**, named after the first two numbers, from the version in production. If
   `release/0.8` already exists from an earlier hotfix, use that instead.

   ```sh
   git fetch origin --tags
   git push origin v0.8.3^{commit}:refs/heads/release/0.8
   ```

2. **Fix the bug** on a new branch from `release/0.8`, and open a pull request with `release/0.8` as its
   base. Leave out `VERSION`.
3. **Try it** on your computer. To try it online, comment `/deploy` to put it on
   [shared dev](shared-dev.md). Then merge.
4. **Release it** with the [usual steps](releasing-applications.md#steps), except that both the new branch
   and the pull request start from `release/0.8`. Raise only the last number, here to `0.8.4`.
5. **Follow the deployment** in
   [csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/releases.md#hotfixes).
6. **Add the fix to the default branch**, so that the next version has it too. Copy the commit from
   step 2 to a new branch, and open a pull request:

   ```sh
   git fetch origin
   git switch -c <branch> origin/HEAD
   git cherry-pick -x <commit from step 2>
   ```

   Don't copy the release commit. An announcement can only be added together with its own version, so
   mention the fix in the next version's announcement if users should see it there.

Keep `release/0.8` for the next hotfix. It is protected like the default branch.

## Limits

- **Don't change the database.** Staging and the next version have migrations of their own, and the two
  can clash. If the fix needs a migration, release it in the next version.
- **Only fixes.** `release/0.8` can't release `0.9.0` or a test release.
- **Older versions need the workflow first.** If `.github/workflows/release.yml` on the new branch doesn't
  mention `release/`, copy that file from the default branch in the pull request with the fix. Without it,
  merging releases nothing.
