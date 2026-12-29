# Workflow versions

The reusable workflows in this repository build, release and deploy every application. A caller
chooses which version it runs, so that a change here reaches one repository at a time, through a
pull request that runs that repository's checks.

## Calling a workflow

Name the full commit SHA of a release, with its tag in a comment:

```yaml
uses: chalmers-choir/.github/.github/workflows/app-release.yml@<commit SHA> # v2.1.0
```

- Don't use `@main`. A mistake here would reach every repository at once.
- Don't use a tag alone. The SHA is what guarantees that the code is what was reviewed.
- Keep the comment. [Renovate](https://docs.renovatebot.com/modules/manager/github-actions/) reads it
  to find newer releases and doesn't update a bare SHA.

The workflows fetch the scripts they need from the same commit, so the SHA is written in one place.

To find the SHA of a release:

```sh
gh api repos/chalmers-choir/.github/commits/v2.1.0 --jq .sha
```

## External actions

Pin repository-based external actions to the full commit SHA of the upstream release. Keep the release tag
in a comment, as for reusable workflows. Resolve the original tag to its commit before pinning; don't upgrade
it just to make the pin. Local `./` references do not need a SHA. Renovate maintains these pins on the
[monthly schedule](releasing-packages.md#dependency-updates).

## Releasing a new version

Tag this repository when a change to the reusable workflows, or to the scripts they run, should
reach the callers. Documentation changes need no tag.

| Change | Version |
| --- | --- |
| Callers must change something: an input, a secret, a permission or a required file | Major |
| New optional behaviour | Minor |
| A fix | Patch |

1. Raise the version in `VERSION`, in the pull request with the change or in one of its own. A comment
   on the pull request previews the release.
2. Merge it. When the checks have passed on `main`, the *Release* workflow creates the tag and the
   GitHub Release on that commit. If callers must change something, edit the release to say what.
3. Update one application first, open a pull request there and check that its release preview works.
   Then update the others.

If the *Release* workflow fails, fix the cause and rerun it. It accepts a tag it has already created on
the same commit.

Release tags can't be moved or deleted. Fix a bad release with a new one. To go back, restore the
previous SHA in the caller.
