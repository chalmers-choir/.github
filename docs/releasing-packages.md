# Package releases

csk-shared releases every workspace package that is not marked private. Name each
package @chalmers-choir/ followed by its directory name. Run the workspace checks,
including `bun run test:package`. Change only the requested manifest versions and refresh bun.lock.
One merge can release several packages. The release job filters history by package,
internal dependencies and common build inputs. Prefer squash merges with PR numbers.

## Trusted publishing

In each package's npm settings add a GitHub Actions trusted publisher.
Use organization `chalmers-choir`, repository `csk-shared`, calling workflow
`publish.yml`, no environment, and allow direct `npm publish`. The shared
workflow file is not the publisher identity. GitHub-hosted runners and Node 24 provide the OIDC-capable npm CLI.
No npm token or registry secret is needed.

With a maintainer account, check existing publishers first
and add any missing entries. Confirm npm's browser prompts.

```sh
npx npm@latest trust list @chalmers-choir/release-notes
npx npm@latest trust github @chalmers-choir/release-notes --repo chalmers-choir/csk-shared --file publish.yml --allow-publish
```

Older npm versions reject `--allow-publish`. Without it the publisher can only stage a
version, and the publish job fails. To add the permission, revoke the entry with
`npx npm@latest trust revoke <package> --id <id from the list>` and create it again.

Repeat for every other package. Keep existing unrelated publishers intact.
[Admin guide](https://docs.npmjs.com/trusted-publishers/).

## Recovery

The preview job cannot request an OIDC token. Only default-branch version
changes start the publishing job. If authentication fails, verify the publisher
and direct publishing permission, then rerun the failed job. A new name may
require a maintainer to bootstrap the initial archive from the release tag.
If registry metadata lags the uploaded tarball, wait for the version endpoint.
Recovery verifies identical archives and completes missing GitHub Releases.
An integrity mismatch or dist-tag rewind stops the job. Never unpublish or
replace an artifact. Consumers adopt exact versions through their own PRs.

## Updates in the applications

Renovate opens one pull request per application when a new version is on npm. Each
application's `renovate.json` extends [`renovate-preset.json`](../renovate-preset.json),
which covers only `@chalmers-choir/` packages, keeps exact versions and never merges.
