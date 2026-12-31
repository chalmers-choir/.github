# Release an application

For publishing a new version of an application that is already
[set up for releases](release-setup.md#an-application).

## Before you start

- You can push a branch to the application's repository. Pull requests from forks get no preview.
- The previous release has finished. Release one version at a time.
- If the release needs new or changed environment variables, read how to
  [change a variable](https://github.com/chalmers-choir/csk-infra/blob/main/docs/environment.md#adding-changing-or-removing-a-variable)
  first.

## Steps

1. **Raise the version.** On a new branch, change `VERSION` to the
   [next version](versioning.md), such as `0.8.0`. Use `0.8.0-rc.1` to try it on staging only.
2. **Tell the users.** Add `releases/v0.8.0.json` with the news in each of the application's languages.
   The [release-notes package](https://github.com/chalmers-choir/csk-shared/tree/main/packages/release-notes#quick-start)
   describes the format. If users won't notice anything, add the label `skip-whats-new` instead.
3. **Open a pull request.** If it contains nothing but the release, add the label `release-only`, which
   leaves it out of the list of changes. Create the label if the repository doesn't have it.
4. **Read the preview.** The *Release* workflow comments with the version, the changes and the
   deployment targets. Check that the list is what you expect to release.
5. **Merge** when the checks have passed and the pull request is approved.
6. **Follow the *Release* run** on the default branch. When it is done, the version is under *Releases*
   in the repository.
7. **Follow the deployment** in
   [csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/releases.md). Staging comes
   first. A release with migrations or changed variables waits there for a manual merge, and production
   may need one too.

If something fails, go to [Release recovery](release-recovery.md). To undo a deployed release,
[roll back in csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/releases.md#roll-back).

## Correct the user-facing release history

Add, edit or remove files in `releases/` in an ordinary pull request without changing `VERSION`.
Every announcement must correspond to a published GitHub Release with the matching tag (stable or
prerelease); the proposed new version in a release PR is the only exception. Releases need not have
announcements. A new release without one still needs `skip-whats-new`.

The ordinary PR does not publish a release, move a tag or rebuild old images. The updated history is
included in the application's next deployment built from the changed files.
