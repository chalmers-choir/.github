# Scripts

What the shared workflows run. A workflow checks out the calling repository as `source` and this one,
at the workflow's own commit, as `automation`.

| Script | What it does |
| --- | --- |
| `plan.ts` | Checks a version, writes the preview, and tags the merged commit. Uses `announcement.ts` for the announcement in the preview |
| `publish.sh` | Publishes an application's images with `release-images.sh`, or accepts identical ones that exist |
| `npm.ts` | Publishes a package to npm, or accepts an identical one that exists |
| `finish.sh` | Creates the GitHub Release |
| `request-deployment.sh` | Asks csk-infra to deploy a release |
| `github_settings.py` | Manages [repository settings](../docs/repository-settings.md). No workflow runs it |

## Running them by hand

`release-images.sh` and `request-deployment.sh` also work from an application's checkout, for when GitHub
Actions doesn't. `--help` shows how, and csk-infra's
[emergency guide](https://github.com/chalmers-choir/csk-infra/blob/main/docs/emergency.md) says when.

## Changing them

Run the tests from the root of the repository. They need Bun, Python, `jq`,
[ShellCheck](https://www.shellcheck.net) and [actionlint](https://github.com/rhysd/actionlint):

```sh
bun test scripts
for test in scripts/test_*.py; do python3 "$test"; done
shellcheck scripts/*.sh
actionlint
```

A change reaches the other repositories when it is [released](../docs/workflow-versions.md) and they
update.
