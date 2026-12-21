# Version conventions

Use a single SemVer without a v prefix. Build metadata is excluded because OCI tags
cannot represent + and npm strips it. Versions increase strictly within each release line.
Tags and published artifacts are permanent. Protect release tag patterns against edits
and deletion, and require reviewed PRs and the Release check on the default branch.

| Source | Tag | Stable | Candidate |
| --- | --- | --- | --- |
| VERSION | v0.6.0 | Staging then eligible for production | Staging only |
| packages/name/package.json | name/v0.6.0 | npm latest | npm alpha, beta or rc |

0.x is stable unless it has a prerelease suffix. Use 0.7.0-rc.1, 0.7.0-rc.2,
then 0.7.0. Existing maintenance-v tags and early stable tags marked as GitHub
prereleases still count as historical boundaries.
