# Releasing CSK software

Ordinary changes need a clear PR title and description. GitHub Releases preserve
technical history. Keep migration and configuration instructions in the PR.

* [Release an application](releasing-applications.md) by changing VERSION.
* [Release a package](releasing-packages.md) by changing its manifest version.
* [Version and tag rules](versioning.md) and [application contract](application-contract.md).
* [Deployment and recovery](https://github.com/chalmers-choir/csk-infra/blob/main/docs/releases.md).

Review the preview and required tests, then merge. The default-branch run validates
the merged tree again. Wait for one release to finish before merging another.
Use a fresh PR if the version is already taken. A branch ruleset should require
up-to-date PRs, prevent direct pushes, and require checks. Fork PR tokens cannot
post previews. Prepare release PRs in the same repository.
