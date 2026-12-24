#!/usr/bin/env bash
# Asks csk-infra to deploy a published release, as the shared propose-deployment workflow does: a
# test release (v1.2.3-rc.1) to staging only, a release (v1.2.3) to staging and as a production PR.
# Run it from the app's checkout when GitHub Actions can't (scripts/README.md).
#
#   request-deployment.sh --tag v1.2.3 --app <app> [--migrations <dir>] [--repo owner/name] \
#     [--infra-repo owner/name] [--hotfix]
#   request-deployment.sh ... --local <path to a csk-infra checkout>
#   request-deployment.sh ... --dry-run
#
# It reads the pinned image references from the release notes and works out whether <dir> (the
# app's migrations) changed since the previous release of the same kind. Without --local it starts
# csk-infra's "Propose deployment" workflow; with --local it runs that workflow's script,
# scripts/release/deploy-release.py, from your csk-infra checkout instead, so no GitHub Actions run at all.
#
# --dry-run prints what it would ask for, or with --local, deploy-release.py's dry run.
#
# --hotfix lets a release from a release/X.Y branch reach production while staging runs a newer version.
#
# --repo (the app's repository) defaults to the origin remote's. NOTES and RELEASE_URL in the
# environment replace reading the release with gh.

set -euo pipefail

usage() { awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; }

# The repository: GitHub Actions names it; locally it's the one the origin remote points at, never
# gh's default, which in a fork's checkout can be the upstream.
origin_repo() {
  if [ -n "${GITHUB_REPOSITORY:-}" ]; then echo "$GITHUB_REPOSITORY"; return; fi
  git remote get-url origin | sed -E 's#^(git@github\.com:|ssh://git@github\.com/|https://github\.com/)##; s#\.git$##'
}

tag="" app="" repo="" migrations_dir="" infra_repo=chalmers-choir/csk-infra local_infra="" dry_run=false hotfix=false
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) tag="${2:-}"; shift 2 ;;
    --app) app="${2:-}"; shift 2 ;;
    --repo) repo="${2:-}"; shift 2 ;;
    --migrations) migrations_dir="${2:-}"; shift 2 ;;
    --infra-repo) infra_repo="${2:-}"; shift 2 ;;
    --local) local_infra="${2:-}"; shift 2 ;;
    --dry-run) dry_run=true; shift ;;
    --hotfix) hotfix=true; shift ;;
    -h | --help) usage; exit 0 ;;
    *) echo "Unknown argument $1" >&2; usage >&2; exit 2 ;;
  esac
done
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]] || { echo "--tag must be vX.Y.Z[-suffix]" >&2; exit 2; }
[ -n "$app" ] || { usage >&2; exit 2; }
[ -n "$repo" ] || repo="$(origin_repo)"

notes="${NOTES:-}" release_url="${RELEASE_URL:-}"
if [ -z "$notes" ] || [ -z "$release_url" ]; then
  release="$(gh release view "$tag" -R "$repo" --json body,url,isDraft)"
  [ "$(jq -r .isDraft <<<"$release")" = false ] || { echo "$tag is still a draft: publish it first." >&2; exit 1; }
  notes="$(jq -r .body <<<"$release")" release_url="$(jq -r .url <<<"$release")"
fi

# The release workflow lists each image as ghcr.io/<owner>/<image>:<version>@sha256:<digest>.
images="$(grep -oE 'ghcr\.io/[a-z0-9-]+/[a-z0-9-]+:[^@` ]+@sha256:[0-9a-f]{64}' <<<"$notes" | sort -u | tr '\n' ' ' || true)"
[ -n "$images" ] || { echo "The release notes list no pinned images; was the release drafted by the release workflow?" >&2; exit 1; }

# The release to compare migrations with. For a real release, the previous real one, which
# production runs: comparing with its own release candidate would hide migrations the candidate
# added. For a test release, the previous tag of any kind.
git fetch -q --tags origin 2>/dev/null || true
if [[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  previous="$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude 'v*-*' "${tag}^" 2>/dev/null || true)"
else
  previous="$(git describe --tags --abbrev=0 --match 'v[0-9]*' "${tag}^" 2>/dev/null || true)"
fi
if [ -z "$migrations_dir" ]; then
  migrations=no
elif [ -z "$previous" ]; then
  migrations=unknown
elif git diff --quiet "$previous" "$tag" -- "$migrations_dir"; then
  migrations=no
else
  migrations=yes
fi
echo "▸ $app ${tag#v}: migrations since ${previous:-the first release}: $migrations"

if [ -n "$local_infra" ]; then
  flags=()
  $dry_run && flags+=(--dry-run)
  $hotfix && flags+=(--hotfix)
  # shellcheck disable=SC2086 # images is a space-separated list
  "$local_infra/scripts/release/deploy-release.py" --app "$app" --version "${tag#v}" \
    --release-url "$release_url" --migrations "$migrations" "${flags[@]+"${flags[@]}"}" $images
elif $dry_run; then
  echo "Would run $infra_repo's propose-deployment.yml with app=$app version=${tag#v} migrations=$migrations hotfix=$hotfix"
  echo "  images: $images"
  echo "  release_url: $release_url"
else
  # Only for hotfixes, so that an ordinary request stays as it was.
  inputs=()
  $hotfix && inputs+=(-f hotfix=true)
  gh workflow run propose-deployment.yml --repo "$infra_repo" \
    -f sha="$(git rev-parse "$tag^{commit}")" -f app="$app" -f version="${tag#v}" -f images="$images" \
    -f release_url="$release_url" -f migrations="$migrations" \
    "${inputs[@]+"${inputs[@]}"}"
  echo "Asked $infra_repo to deploy $app ${tag#v}."
fi
