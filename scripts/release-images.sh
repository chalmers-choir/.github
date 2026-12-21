#!/usr/bin/env bash
# Builds an app's release images from a tag and pushes them to GHCR, as the shared release
# workflow does. Run it from the app's checkout when GitHub Actions can't (scripts/README.md).
#
#   release-images.sh --tag v1.2.3 --image <name>=<Dockerfile>[:<target>]... \
#     [--build-arg KEY=VALUE]... [--owner <owner>] [--bare-sha-tag] [--no-push]
#
# Each image is built once for linux/amd64 from a clean worktree of the tag and pushed as
# ghcr.io/<owner>/<name>, tagged with the version (v1.2.3 → 1.2.3) and sha-<commit>, never a moving
# tag. It prints one line per image, <name> <reference with digest>, which draft-release.sh takes.
# Every build also gets APP_VERSION=<version> (1.2.3), so an image can report what it serves (each
# app's /api/health does, which the post-deploy check in csk-infra waits for).
#
# <owner> defaults to the owner of the origin remote's repository. An empty build argument
# fails, so a missing value can't produce a broken image. Pushing uses Docker's login to ghcr.io
# (`gh auth token | docker login ghcr.io -u <user> --password-stdin`; the token needs
# write:packages).

set -euo pipefail

usage() { awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; }

# The repository: GitHub Actions names it; locally it's the one the origin remote points at, never
# gh's default, which in a fork's checkout can be the upstream.
origin_repo() {
  if [ -n "${GITHUB_REPOSITORY:-}" ]; then echo "$GITHUB_REPOSITORY"; return; fi
  git remote get-url origin | sed -E 's#^(git@github\.com:|ssh://git@github\.com/|https://github\.com/)##; s#\.git$##'
}

tag="" owner="" bare_sha=false push=true
images=() build_args=()
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) tag="${2:-}"; shift 2 ;;
    --image) images+=("${2:-}"); shift 2 ;;
    --build-arg) build_args+=("${2:-}"); shift 2 ;;
    --owner) owner="${2:-}"; shift 2 ;;
    --bare-sha-tag) bare_sha=true; shift ;;
    --no-push) push=false; shift ;;
    -h | --help) usage; exit 0 ;;
    *) echo "Unknown argument $1" >&2; usage >&2; exit 2 ;;
  esac
done
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]] || { echo "--tag must be vX.Y.Z[-suffix]" >&2; exit 2; }
[ ${#images[@]} -gt 0 ] || { echo "Give at least one --image" >&2; exit 2; }
for arg in "${build_args[@]+"${build_args[@]}"}"; do
  [[ "$arg" =~ ^[A-Za-z_][A-Za-z0-9_]*=.+ ]] || { echo "Build argument '${arg%%=*}' is empty or malformed" >&2; exit 1; }
done
[ -n "$owner" ] || owner="$(origin_repo)" owner="${owner%%/*}"

git rev-parse -q --verify "refs/tags/$tag" >/dev/null || git fetch -q origin tag "$tag"
commit="$(git rev-parse "$tag^{commit}")"
version="${tag#v}"

# A clean worktree of the tag, so local changes can't end up in a release image.
work="$(mktemp -d)"
cleanup() { git worktree remove --force "$work" >/dev/null 2>&1 || rm -rf "$work"; }
trap cleanup EXIT
git worktree add -q --detach "$work" "$commit"

for spec in "${images[@]}"; do
  [[ "$spec" =~ ^([a-z0-9-]+)=([^:]+)(:([A-Za-z0-9_.-]+))?$ ]] || { echo "Not <name>=<Dockerfile>[:<target>]: $spec" >&2; exit 2; }
  name="${BASH_REMATCH[1]}" file="${BASH_REMATCH[2]}" target="${BASH_REMATCH[4]}"
  ref="ghcr.io/$owner/$name"
  args=(--platform linux/amd64 --file "$work/$file" --tag "$ref:$version" --tag "$ref:sha-$commit")
  $bare_sha && args+=(--tag "$ref:$commit")
  [ -n "$target" ] && args+=(--target "$target")
  args+=(--build-arg "APP_VERSION=$version")
  for arg in "${build_args[@]+"${build_args[@]}"}"; do args+=(--build-arg "$arg"); done
  # In GitHub Actions, reuse layers from the previous release (BUILDX_CACHE=gha).
  [ "${BUILDX_CACHE:-}" = gha ] && args+=(--cache-from "type=gha,scope=$name" --cache-to "type=gha,mode=max,scope=$name")
  metadata="$(mktemp)"
  if $push; then args+=(--push); else args+=(--load); fi
  echo "▸ Building $ref:$version" >&2
  docker buildx build "${args[@]}" --metadata-file "$metadata" "$work" >&2
  digest="$(jq -r '."containerimage.digest" // empty' "$metadata")"
  rm -f "$metadata"
  if $push; then
    [ -n "$digest" ] || { echo "No digest for $ref:$version" >&2; exit 1; }
    echo "$name $ref:$version@$digest"
  else
    echo "$name $ref:$version (built locally, not pushed)"
  fi
done
