# Release scripts

The shared workflows are thin wrappers around these scripts, so when GitHub Actions is down or
misbehaving, a maintainer can run the same release from a laptop. Run them from the **app's**
checkout. They find the app's repository from the `origin` remote, never `gh`'s default, which in a
fork can be the upstream.

| Script | Workflow step it is | Needs |
| --- | --- | --- |
| [release-images.sh](release-images.sh) | `release.yml` → images: build and push each image | docker with buildx, logged in to ghcr.io |
| [draft-release.sh](draft-release.sh) | `release.yml` → draft-release: the draft GitHub Release | gh |
| [request-deployment.sh](request-deployment.sh) | `propose-deployment.yml`: ask csk-infra to deploy | gh; with `--local`, a csk-infra checkout |

Each prints its usage with `--help`. Get them with a checkout of this repository next to the apps:

```bash
git clone https://github.com/chalmers-choir/.github ~/projects/csk/chalmers-choir-github
S=~/projects/csk/chalmers-choir-github/scripts
```

## A whole release by hand

From the app's checkout, after the release PR is merged. CSK Hub as the example; take the image
names, Dockerfile targets and build arguments from the app's own `.github/workflows/release.yml`.

```bash
git fetch origin && git tag -a v0.3.0 -m "CSK Hub v0.3.0" origin/master && git push origin v0.3.0
gh auth token | docker login ghcr.io -u "$(gh api user -q .login)" --password-stdin
```

`gh auth token` needs the `write:packages` scope: `gh auth refresh -s write:packages` adds it.

1. Build and push the images. It prints `<name> <reference>` for each:

   ```bash
   $S/release-images.sh --tag v0.3.0 \
     --image csk-hub-api=deploy/Dockerfile:api --image csk-hub-web=deploy/Dockerfile:web \
     --build-arg VITE_VAPID_PUBLIC_KEY="$(gh variable get VAPID_PUBLIC_KEY -R liamcco/csk-hub)" \
     | tee images.txt
   ```

   Every image also gets the build argument `APP_VERSION` (`0.3.0`), which the apps report on
   `/api/health`.

2. Draft the release, one `<label>=<reference>` per image:

   ```bash
   $S/draft-release.sh --tag v0.3.0 --title "CSK Hub" \
     "API=$(awk '$1 == "csk-hub-api" { print $2 }' images.txt)" \
     "Web=$(awk '$1 == "csk-hub-web" { print $2 }' images.txt)"
   ```

3. Read the draft on GitHub and publish it.

4. Deploy it. `--dry-run` first shows what it would do:

   ```bash
   $S/request-deployment.sh --tag v0.3.0 --app csk-hub --migrations apps/api/drizzle --dry-run
   ```

   - Without `--local`, it starts csk-infra's *Propose deployment* workflow, as the app's workflow
     does: use this when only the app's Actions are broken.
   - With `--local ~/projects/csk/csk-infra`, it runs that workflow's script from your csk-infra
     checkout instead, so no GitHub Actions run at all. It deploys staging, opens the production PR,
     and needs push access to csk-infra
     ([csk-infra/docs/emergency.md](https://github.com/chalmers-choir/csk-infra/blob/main/docs/emergency.md)).

## Results are the same

- Images get the same tags as in Actions, the version and `sha-<commit>`, and are built from a clean
  worktree of the tag, so uncommitted changes never end up in an image.
- A release already drafted, a staging stack already on that version, or a production PR already
  open is left as it is (the PR's body is updated), so running a step twice, or after Actions did it,
  is safe.
- The only difference you'll see is "Opened by hand" in csk-infra PR bodies.

## Changing them

The workflows check out this repository at `shared-ref` (default `v1`) to run the scripts, so a
script change reaches every app when `v1` moves, together with the workflows. Test a change from a
branch by calling the workflow `@<branch>` with `shared-ref: <branch>`.
