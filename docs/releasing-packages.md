# Release a package

For publishing a new version of a package in [csk-shared](https://github.com/chalmers-choir/csk-shared).
A package that has never been published needs [setup](release-setup.md#a-package) as well.

The npm publisher uses Node.js 26 LTS and checks the required npm version for trusted publishing.

## Steps

1. **Raise the version.** On a new branch in csk-shared, change `version` in
   `packages/<name>/package.json` to the [next version](versioning.md). Run `bun install` to update
   `bun.lock`. One pull request can release several packages.
2. **Check the package** as its users will install it:

   ```sh
   bun run test:package
   ```

3. **Open a pull request** and read the preview, one comment for each package. It lists the commits that
   changed the package, the packages it depends on or the shared build files.
4. **Squash and merge** when the checks have passed. The release notes are made from commit titles, and
   squashing puts the pull request number in them.
5. **Follow the *Packages* run** on `main`. When it is done, the version is on npm and under *Releases*.

If something fails, go to [Release recovery](release-recovery.md#packages).

## Dependency updates

The six applications, csk-shared and .github extend [the common Renovate preset](../renovate-preset.json). Ordinary npm, Bun, Docker image and GitHub Actions minor, patch and digest upgrades are grouped monthly on the first day of the month (Stockholm time), after a three-day release-age delay. Major upgrades are proposed separately; related Drizzle, Vite, React, Bun runtime and CSK shared package major updates are grouped. Review monthly updates together across repositories to keep common versions aligned. Renovate never merges automatically.

Review Bun's packageManager and Dockerfile versions together. Direct dependencies are pinned; library peer ranges remain ranges. Drizzle follows release candidates until stable. Keep the deliberate TypeScript 6 compiler exceptions until upstream supports TypeScript 7. Keep the cross-spawn override in Hey API generators below v8 until Hey API supports the v8 exports. GitHub vulnerability alerts bypass the schedule and release-age delay. Enable dependency graph and Dependabot alerts and ensure Renovate has access. Docker image release age is checked where the registry provides timestamps. Container image updates also include application Dockerfile bases (including Caddy and Node). The action manager updates only pinned action and reusable-workflow references, not CI runtime inputs, runner versions or service images. The infrastructure repository inherits the same monthly policy for the actions and an explicit allowlist of third-party Compose images (including the anchored Mailpit image); GitOps application image pins remain exclusively owned by release automation. PostgreSQL major upgrades are always manual.
