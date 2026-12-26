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

## Updates in the applications

Renovate opens one pull request in each application that uses the package. Review and merge it like any
other. Its settings are in [`renovate-preset.json`](../renovate-preset.json), which each application's
`renovate.json` extends. They cover only `@chalmers-choir/` packages and,
once a month, the lint tools. They keep exact versions and never merge.
