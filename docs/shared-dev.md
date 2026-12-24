# Shared dev

Each application has one dev site, where a pull request can be tried in a real environment before it is
merged. The latest `main` or stable release can be put there too, without affecting staging or production. [csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md) lists the
addresses and runs the sites.

## Deploy to it

The site is public and shares a server with production, so deploy only code you trust and use made-up
data. Deploying replaces whatever was there and runs the new version's migrations. The site's data
stays, except when the database has migrations that the new version doesn't, such as after another pull
request or when going back to the stable release. Then the site starts over with
[demo data](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md#demo-data).

1. Write a new comment on a pull request in the application's repository, with only one of these. You
   need write access.

   | Comment | Deploys |
   | --- | --- |
   | `/deploy` | This pull request. It must be open, and its branch in the repository itself, not in a fork |
   | `/deploy main` | The latest commit on the default branch, also in Hub, where it is called `master` |
   | `/deploy stable` | The latest stable release |

   For the last two, any pull request works, also a merged one. The answer comes there.
2. A 👍 on your comment means that the deployment has started.
3. A new comment with ✅ links to the site when it runs your version. It also lists what the applications
   it works with run on dev, with ⚠️ for everything that isn't a stable release.

Without a pull request, open *Deploy to shared dev* under *Actions* in the application's repository and
choose **Run workflow**. The answer is then in the run's summary.

New commits don't update the site. Comment again to deploy them.

A stable release, unless it is a [hotfix](hotfixes.md), is also deployed here once it runs in production,
and replaces the pull request. The pull request gets a comment about it when the version is released. Comment `/deploy` to put it back.

If there is no 👍, or no ✅ when the run is done, open the *Deploy to shared dev* run under
*Actions*. If the build passed but the site never answered with the new version, continue in csk-infra's
[recovery section](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md#recovery).

## Set it up for an application

1. Create the application's dev stack, as
   [csk-infra](https://github.com/chalmers-choir/csk-infra/blob/main/docs/dev.md) describes, and add
   [`CSK_INFRA_TOKEN`](https://github.com/chalmers-choir/csk-infra/blob/main/docs/credentials.md#csk_infra_token)
   to the repository.
2. Add the application's address and images to [`deploy-dev.yml`](../.github/workflows/deploy-dev.yml),
   and its address and the applications it works with to [`report.ts`](../scripts/dev/report.ts),
   and release a [new version](workflow-versions.md#releasing-a-new-version) of the workflows.
3. Copy [the starter](../workflow-templates/dev.yml) to `.github/workflows/dev.yml` and choose that
   version. `/deploy` works once the file is on the default branch.
