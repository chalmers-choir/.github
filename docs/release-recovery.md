# Release recovery

Rerunning is safe. A release picks up where it stopped, and accepts tags, images and packages that it
has already published from the same commit. Two rules apply to everything here:

- Never move a tag, or replace or remove something published. Someone may already be running it.
- If a version can't be finished, leave it and release the next one.

## The pull request

The preview comment says that validation failed, and the *Release* check has the reason.

| Message | What to do |
| --- | --- |
| `Expected a higher SemVer` | Raise the version above the current one. Leave out `v` and anything after a `+` |
| `releases only its own fixes` | A [hotfix branch](hotfixes.md) such as `release/0.8` releases `0.8.x` only. Release anything else from the default branch |
| `Expected a version below …` | The default branch has a test release of the same version. Raise it there first, such as from `0.8.4-beta.1` to `0.8.5-beta.1`, and release that |
| `Tag already in use` or `npm version exists` | Choose the next version |
| `Also proposed by #…` | Another open pull request releases the same version. Agree on which one goes first |
| `Conflicting release` | A GitHub Release already has this version. Choose the next one |
| Something about an announcement | Correct the file in `releases/`, or see [how announcements are checked](https://github.com/chalmers-choir/csk-shared/tree/main/packages/release-notes#validation-rules) |

If there is no comment, check that the branch is in the repository itself and not in a fork.

## After merging

Open the failed run on the branch that you merged to.

| What failed | What to do |
| --- | --- |
| A check, by chance | Rerun the failed jobs |
| A check, because of a real fault | Fix it in a new pull request that also raises the version again. A release only starts when the version changes, so the fix alone releases nothing |
| Building or publishing an image | Rerun the failed jobs |
| `Conflicting or incomplete image tags` | See [Image tags that don't match](#image-tags-that-dont-match) |
| `Dispatch verified release pins` | Everything is published, but csk-infra wasn't asked to deploy. Check that [`CSK_INFRA_TOKEN`](https://github.com/chalmers-choir/csk-infra/blob/main/docs/credentials.md#csk_infra_token) hasn't expired, then rerun the failed jobs |

If the application's run succeeded and the version still isn't running, the problem is in the deployment.
Continue with [csk-infra's guide](https://github.com/chalmers-choir/csk-infra/blob/main/docs/releases.md).
Retry there, not here.

### Image tags that don't match

Each image is published with two tags, `<version>` and `sha-<commit>`, which must name the same digest.
The release stops if only one exists or if they differ, because it can't tell which image is right.

Release the next version. Only if that isn't possible, and just one tag is missing, check that the
existing image was built from the release's commit and add the missing tag to that digest. Then rerun
the failed jobs.

## Packages

| Message | What to do |
| --- | --- |
| npm refuses to sign in or publish | Check the package's [trusted publisher](release-setup.md#a-package), then rerun the failed job. One created without `--allow-publish` can't publish: remove it with `npx npm@latest trust revoke <package> --id <id from the list>` and create it again |
| `Published archive differs` | npm has this version with other contents. Release the next version |
| `Refusing to rewind dist-tag` | npm already has a newer version in the same channel. Release a version above it |

npm can take a few minutes to show a new version. Wait before deciding that it is missing.

## When GitHub Actions is down

Release and deploy from your own computer with
[csk-infra's emergency guide](https://github.com/chalmers-choir/csk-infra/blob/main/docs/emergency.md).
