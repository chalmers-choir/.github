# Release setup

Done once for each new application or package. After that, follow the
[release guides](releasing.md).

## An application

The application must follow the [application contract](application-contract.md) and have
[CI](continuous-integration.md), since a release runs the same checks.

1. **Prepare the deployment.** csk-infra needs a stack for the application and must know its name and
   images. Follow
   [Adding a new app](https://github.com/chalmers-choir/csk-infra/blob/main/docs/setup.md#9-adding-a-new-app-later).
2. **Add the token** [`CSK_INFRA_TOKEN`](https://github.com/chalmers-choir/csk-infra/blob/main/docs/credentials.md#csk_infra_token)
   to the repository's Actions secrets. It lets the release ask csk-infra for a deployment.
3. **Add the workflow.** Copy [the starter](../workflow-templates/release.yml) to
   `.github/workflows/release.yml`, choose a [workflow version](workflow-versions.md), replace
   `$default-branch` and set:

   | Input | Value |
   | --- | --- |
   | `images` | A JSON list with one entry for each image: `name`, `file` (the Dockerfile) and, if the Dockerfile has several, `target` |
   | `migrations` | The directory with the database migrations |

4. **Group the changes.** Copy `.github/release.yml` from
   [Bookie](https://github.com/chalmers-choir/csk-bookie/blob/main/.github/release.yml). It sorts pull
   requests in the release by label, and leaves out those labelled `release-only`. Create that label
   and `skip-whats-new` in the repository.
5. **Set up announcements** if users should see what is new, with the
   [release-notes package](https://github.com/chalmers-choir/csk-shared/tree/main/packages/release-notes).
   The release checks them once `release-notes.config.json` exists.
6. **Add `VERSION`**, containing only the version. A version without a tag is released when the
   pull request is merged. If the repository already has version tags, start with the latest one, which
   isn't released again.

Then [require the check](repository-settings.md#required-checks) `release / release` on the default branch.

## A package

csk-shared releases every package that isn't marked `private`. It publishes through npm's
[trusted publishing](https://docs.npmjs.com/trusted-publishers/), so there is no npm token. npm can only
trust a workflow for a package that already exists, so the first version is published by hand.

You need to be a maintainer of the organization on npm, and signed in with `npm login`.

1. **Name the package** `@chalmers-choir/<name>`, where `<name>` is its directory in `packages/`.
2. **Protect its tags.** Add `<name>/v*` to csk-shared's `tags` in
   [`repositories.json`](../scripts/repository-management/repositories.json) and
   [apply the settings](repository-settings.md#changing-the-settings).
3. **Merge the pull request** that adds the package. The run creates the tag, and then fails to publish.
4. **Publish the first version from the tag**, in a clean checkout of csk-shared:

   ```sh
   git fetch --tags && git checkout <name>/v0.1.0
   cd packages/<name>
   npx npm@latest publish --access public --ignore-scripts
   ```

   Add `--tag rc` for a release candidate, and likewise for `alpha` and `beta`.
5. **Trust the workflow**, and confirm in the browser:

   ```sh
   npx npm@latest trust github @chalmers-choir/<name> --repo chalmers-choir/csk-shared --file publish.yml --allow-publish
   ```

   `publish.yml` is the workflow in csk-shared, not the shared one that it calls. Older npm versions
   reject `--allow-publish`, so keep `npx npm@latest`.
6. **Rerun the failed job.** It recognizes the published version and creates the GitHub Release.

To see what a package trusts, run `npx npm@latest trust list @chalmers-choir/<name>`.
