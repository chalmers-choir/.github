# Shared dev

Each application has one dev site, where a pull request can be tried in a real environment before it is
merged. [csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md) lists the
addresses and runs the sites.

## Deploy a pull request

The site is public and shares a server with production, so deploy only code you trust and use made-up
data. Deploying replaces whatever was there and runs the pull request's migrations. The site's data
stays, except when migrations from another pull request are left behind. Then the site starts over with
[demo data](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md#demo-data).

1. Write a new comment on the pull request with only `/deploy`. You need write access, and the branch
   must be in the repository itself, not in a fork.
2. A 👍 on your comment means that the deployment has started.
3. A new comment with ✅ links to the site when it runs your version.

Pushing more commits doesn't update the site. Comment again to deploy them.

A stable release, unless it is a [hotfix](hotfixes.md), is also deployed here once it runs in production,
and replaces the pull request. The pull request gets a comment about it when the version is released. Comment `/deploy` to put it back.

If there is no 👍, or no ✅ when the run is done, open the *Deploy PR to shared dev* run under
*Actions*. If the build passed but the site never answered with the new version, continue in csk-infra's
[recovery section](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md#recovery).

## Set it up for an application

1. Create the application's dev stack, as
   [csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md) describes, and add
   [`CSK_INFRA_TOKEN`](https://github.com/chalmers-choir/csk-infra/blob/main/docs/credentials.md#csk_infra_token)
   to the repository.
2. Add the application's address and images to [`deploy-dev.yml`](../.github/workflows/deploy-dev.yml),
   and release a [new version](workflow-versions.md#releasing-a-new-version) of the workflows.
3. Copy [the starter](../workflow-templates/dev.yml) to `.github/workflows/dev.yml` and choose that
   version. `/deploy` works once the file is on the default branch.
