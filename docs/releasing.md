# Releasing

A release starts when a pull request that raises a version is merged. Nobody creates tags or GitHub
Releases by hand. Other pull requests don't touch the version, and collect until the next release.

- [Release an application](releasing-applications.md)
- [Release a hotfix](hotfixes.md), when the default branch already has a later version
- [Release a package](releasing-packages.md)
- [Release recovery](release-recovery.md), when something fails
- [Versions and tags](versioning.md), to choose the number
- [Release setup](release-setup.md), once for each new application or package

The shared workflows are released in their own way, described in [Workflow versions](workflow-versions.md).

## What happens

| When | Application | Package |
| --- | --- | --- |
| The pull request is open | A comment previews the version, the changes and where it will be deployed | A comment previews the version, the changes and the npm channel |
| It is merged | The checks run again on the merged commit | The same |
| They pass | The commit is tagged, and images are published to GHCR with a GitHub Release | The commit is tagged, and the package is published to npm with a GitHub Release |
| Afterwards | csk-infra [deploys it](https://github.com/chalmers-choir/csk-infra/blob/main/docs/releases.md) | Renovate opens a pull request in each application that uses it |

The GitHub Release lists the pull requests or commits since the previous one. This is why ordinary pull
requests need a clear title, and why migration and configuration instructions belong in their
descriptions.
