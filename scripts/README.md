# Scripts

| Directory | What it holds |
| --- | --- |
| [`dev/`](dev) | What the shared workflow for [shared dev](../docs/shared-dev.md) runs: `report.ts` says which versions the applications there have |
| [`release/`](release) | What the shared workflows run to release applications and packages |
| [`repository-management/`](repository-management) | The organization's [repository settings](../docs/repository-settings.md), and the script that applies them. No workflow runs it |
| [`../tests/`](../tests) | The tests, in the same directories |

## Release scripts

A workflow checks out the calling repository as `source` and this one, at the workflow's own commit, as
`automation`. It doesn't install anything, so these scripts can't import packages.

| Script | What it does |
| --- | --- |
| `plan.ts` | Checks a version, writes the preview, and tags the merged commit. Uses `announcement.ts` for the announcement in the preview |
| `preflight.ts` | Read-only decision whether to repeat CI for an application push; uses the planner's version-reading rules |
| `publish.sh` | Publishes an application's images with `release-images.sh`, or accepts identical ones that exist |
| `npm.ts` | Publishes a package to npm, or accepts an identical one that exists |
| `finish.sh` | Creates the GitHub Release |
| `request-deployment.sh` | Asks csk-infra to deploy a release |
| `replaced-preview.ts` | Comments on the pull request that the release will replace on shared dev |

`release-images.sh` and `request-deployment.sh` also work from an application's checkout, for when GitHub
Actions doesn't. `--help` shows how, and csk-infra's
[emergency guide](https://github.com/chalmers-choir/csk-infra/blob/main/docs/emergency.md) says when.

## Changing them

Run the checks from the root of the repository. They need [Bun](https://bun.sh), `jq`,
[ShellCheck](https://www.shellcheck.net) and [actionlint](https://github.com/rhysd/actionlint). On macOS,
install the last three with `brew install jq shellcheck actionlint`. Then run:

```sh
bun install
bun run format
bun run lint
bun run typecheck
bun run test
shellcheck scripts/release/*.sh
actionlint
```

A change to a release script or a shared workflow reaches the other repositories when it is
[released](../docs/workflow-versions.md) and they update.
