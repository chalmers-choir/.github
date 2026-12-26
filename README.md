# CSK engineering

How Chalmers Sångkör's software is developed, checked and released. This repository holds the
conventions and the automation that the organization's other repositories share.

## What do you want to do?

| I want to | Go to |
| --- | --- |
| See which applications and repositories there are | [Organization profile](profile/README.md) |
| Work on an application | The README in its repository |
| Try a pull request, `main` or a release in a real environment | [Shared dev](docs/shared-dev.md) |
| Release an application | [Release an application](docs/releasing-applications.md) |
| Fix production while a test release is on staging | [Release a hotfix](docs/hotfixes.md) |
| Release a shared package | [Release a package](docs/releasing-packages.md) |
| Fix a release that failed | [Release recovery](docs/release-recovery.md) |
| Deploy, or change something in production | [csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/README.md) |
| Let a coding agent deploy to dev and sign in there | [Coding agents on dev](docs/agents-on-dev.md) |
| Report, triage or pick up an issue | [Issue tracker](docs/issue-tracker.md) |
| Write documentation | [Documentation conventions](docs/documentation.md) |
| Understand the choir itself: its year, its people and its words | [How the choir works (private)](https://github.com/chalmers-choir/webmasteriet-docs/blob/main/choir/README.md) |
| Look up a word the applications use differently | [Shared glossary](docs/glossary.md) |
| See what coding agents are told | [Agent instructions](AGENTS.md) |

Less often:

| I want to | Go to |
| --- | --- |
| Start a new application | [Application contract](docs/application-contract.md), [file storage](docs/storage.md), then [CI](docs/continuous-integration.md) and [release setup](docs/release-setup.md) |
| Add a repository, or change branch protection | [Repository settings](docs/repository-settings.md) |
| Change the shared workflows or scripts | [Scripts](scripts/README.md), then [workflow versions](docs/workflow-versions.md) |

## How it fits together

1. A pull request in an application runs the [shared checks](docs/continuous-integration.md).
2. A merged pull request that raises the version is [released](docs/releasing.md): the shared
   workflow tags it, builds its images and publishes a GitHub Release.
3. The workflow asks [csk-infra](https://github.com/chalmers-choir/csk-infra) to deploy the release,
   to staging first and then to production.

This works the same way everywhere because every application follows the
[application contract](docs/application-contract.md).

GitHub also uses this repository for the organization's profile page, and for the default pull request
template and security policy of repositories without their own.
