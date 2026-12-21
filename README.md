# chalmers-choir/.github

Shared GitHub setup for the organization's repositories.

| Path | What it does |
| --- | --- |
| `.github/workflows/release.yml` | Reusable: publish an app's images to GHCR on a version tag and draft its release from the changelog |
| `.github/workflows/propose-deployment.yml` | Reusable: when a release is published, ask csk-infra for a deployment PR |
| `.github/workflows/deploy-dev.yml` | Reusable PR builds, shared dev dispatch, health checks and comment feedback |
| `scripts/` | What the release workflows run, also runnable from a laptop when Actions can't ([scripts/README.md](scripts/README.md)) |
| `workflow-templates/` | Starter workflows that call the workflows above (Actions → New workflow) |
| `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md`, `SECURITY.md` | Defaults for every repository in the organization without its own |
| `profile/README.md` | The organization's profile page |

## Using the shared workflows

Copy a starter workflow, or call them directly; each file's header shows the call. Pin the major
version, `@v1`.

The conventions they expect:

- **Tags** `vX.Y.Z` (optionally `-rc.N`). 0.x and `-rc` versions become pre-releases.
- **CHANGELOG.md** with `## Unreleased` on top and sections headed `## vX.Y.Z — YYYY-MM-DD`.
- **Images** on GHCR as `ghcr.io/<owner>/<name>`, tagged with the version and `sha-<commit>`.
- **Deployments** are PRs in [csk-infra](https://github.com/chalmers-choir/csk-infra) that pin images
  by digest. Publishing a release only proposes one.

## Shared dev

Copy `workflow-templates/dev.yml` into the app workflows. Follow
[dev setup](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md) first.
An authorized writer can post a new `/deploy` conversation comment on an open
same-repository PR or dispatch manually from the default branch. A thumbs-up
acknowledges an accepted command. A separate ✅ comment links the verified preview.
The PR build job has package access. The dispatch job uses CSK_INFRA_TOKEN.
Portainer webhook secrets stay in the infrastructure repository.

## Without GitHub Actions

Every step of both release workflows is a script in [scripts/](scripts/README.md), so a release, from images
to the csk-infra deployment, can be run from a laptop with the same result.

## Changing them

Every app pins `@v1`, so a change reaches all of them as soon as `v1` moves. Keep changes backwards
compatible, test them from a branch (`@<branch>`) in one app first, then move the tag:

```bash
git tag -f v1 && git push -f origin v1
```

A breaking change gets `v2`; apps move to it one by one.

Default issue and PR templates apply only to repositories inside chalmers-choir that have none of
their own. Repositories elsewhere (such as the liamcco forks) can still call the reusable workflows,
since this repository is public.
