# chalmers-choir/.github

Shared GitHub setup for the organization's repositories.

| Path | What it does |
| --- | --- |
| [GitHub settings](github/README.md) | Preview and manage repository protections, ownership and merge settings |
| [Application contract](docs/application-contract.md) | What every deployed application must do: configuration, health, logging, commands |
| [Release guide](docs/releasing.md) | Version changes, previews, publishing and recovery |
| [Documentation conventions](docs/documentation.md) | How to write documentation, and which repository owns what |
| [Issue tracker](docs/issue-tracker.md) | How to work with GitHub Issues, and what the triage labels mean |
| [Workflow versions](docs/workflow-versions.md) | How to call the reusable workflows, and how to release a new version of them |
| [Continuous integration](docs/continuous-integration.md) | How applications use the shared checks, and which check to require |
| [Application CI workflow](.github/workflows/app-ci.yml) | Checks, build, database and browser tests for applications |
| [Application workflow](.github/workflows/app-release.yml) | GHCR, GitHub Releases and infra dispatch |
| [Package workflow](.github/workflows/package-release.yml) | Independent npm releases and package notes |
| `.github/workflows/deploy-dev.yml` | Reusable PR builds, shared dev dispatch, health checks and comment feedback |
| `scripts/` | What the release workflows run, also runnable from a laptop when Actions can't ([scripts/README.md](scripts/README.md)) |
| [`renovate-preset.json`](renovate-preset.json) | Renovate settings for the applications: updates of our own packages ([package releases](docs/releasing-packages.md#updates-in-the-applications)) |
| `workflow-templates/` | Starter workflows that call the workflows above (Actions → New workflow) |
| `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md`, `SECURITY.md` | Defaults for every repository in the organization without its own |
| `profile/README.md` | The organization's profile page |

## Shared dev

Copy `workflow-templates/dev.yml` into the app workflows. Follow
[dev setup](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md) first.
An authorized writer can post a new `/deploy` conversation comment on an open
same-repository PR or dispatch manually from the default branch. A thumbs-up
acknowledges an accepted command. A separate ✅ comment links the verified preview.
The PR build job has package access. The dispatch job uses CSK_INFRA_TOKEN.
Portainer webhook secrets stay in the infrastructure repository.

## Changing automation

Callers choose which version they run. [Workflow versions](docs/workflow-versions.md) describes how to
release a change and roll it out.
