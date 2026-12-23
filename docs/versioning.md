# Versions and tags

Versions follow [SemVer](https://semver.org), written without a leading `v`: `0.8.0`. Each release has a
higher version than the one before.

## Choosing a version

| Change | From `1.4.2` | From `0.4.2` |
| --- | --- | --- |
| Something users or other applications rely on stops working as before | `2.0.0` | `0.5.0` |
| New functionality | `1.5.0` | `0.5.0` |
| Only fixes | `1.4.3` | `0.4.3` |

To try a release first, add a suffix and count up: `0.8.0-rc.1`, `0.8.0-rc.2`, then `0.8.0`. A version
with a suffix is a prerelease. Every other version is stable, including those that start with `0`.

Build metadata, such as `0.8.0+5`, isn't allowed, since image tags can't contain `+` and npm removes it.

## What a version leads to

| | Version is in | Tag | Stable | Prerelease |
| --- | --- | --- | --- | --- |
| Application | `VERSION` | `v0.8.0` | Staging, then production | Staging only |
| Package | `packages/<name>/package.json` | `<name>/v0.8.0` | npm's `latest` | npm's `alpha`, `beta` or `rc`, which must be the suffix |

The notes for a stable release cover everything since the previous stable one. Those for a prerelease
cover what is new since the version before it.

Tags and published versions are permanent. Correct a bad release with a new version.
