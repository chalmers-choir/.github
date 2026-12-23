# Release scripts

Run `bun test scripts/plan.test.ts`, `shellcheck scripts/*.sh` and `actionlint` before changing automation.
The reusable workflows check out the caller as source and their own commit as automation.
plan.ts reads both Git trees, comments on PRs, and records validated tags on merged commits.
publish.sh and npm.ts verify existing artifacts before publishing. finish.sh creates the release.
This repository releases itself with plan.ts and finish.sh, without images or deployment.
request-deployment.sh passes explicit pins and SHA to infra.

For operator intervention use [recovery](../docs/releasing-applications.md) and
[infra emergency procedures](https://github.com/chalmers-choir/csk-infra/blob/main/docs/emergency.md).
