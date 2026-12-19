#!/usr/bin/env bash
# Drafts an app's GitHub Release, as the shared release workflow does. Run it from the app's
# checkout when GitHub Actions can't (scripts/README.md).
#
#   draft-release.sh --tag v1.2.3 --title "<App>" [--changelog CHANGELOG.md] [--repo owner/name] \
#     <label>=<image reference with digest>...
#
# The draft holds the changelog section headed "## v1.2.3 — date", a table of the images in the
# order given (one row per <label>), and GitHub's generated PR notes since the previous release of
# the same kind. 0.x and -suffix versions are pre-releases. If the tag already has a release, it
# changes nothing. A maintainer reviews and publishes the draft. --repo defaults to the origin
# remote's repository.

set -euo pipefail

usage() { awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; }

# The repository: GitHub Actions names it; locally it's the one the origin remote points at, never
# gh's default, which in a fork's checkout can be the upstream.
origin_repo() {
  if [ -n "${GITHUB_REPOSITORY:-}" ]; then echo "$GITHUB_REPOSITORY"; return; fi
  git remote get-url origin | sed -E 's#^(git@github\.com:|ssh://git@github\.com/|https://github\.com/)##; s#\.git$##'
}

tag="" title="" changelog=CHANGELOG.md repo=""
rows=()
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) tag="${2:-}"; shift 2 ;;
    --title) title="${2:-}"; shift 2 ;;
    --changelog) changelog="${2:-}"; shift 2 ;;
    --repo) repo="${2:-}"; shift 2 ;;
    -h | --help) usage; exit 0 ;;
    -*) echo "Unknown option $1" >&2; usage >&2; exit 2 ;;
    *) rows+=("$1"); shift ;;
  esac
done
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?$ ]] || { echo "--tag must be vX.Y.Z[-suffix]" >&2; exit 2; }
[ -n "$title" ] && [ ${#rows[@]} -gt 0 ] || { usage >&2; exit 2; }
[ -n "$repo" ] || repo="$(origin_repo)"
version="${tag#v}"

if gh release view "$tag" -R "$repo" >/dev/null 2>&1; then
  echo "A release for $tag already exists; leaving it as it is."
  exit 0
fi

notes="$(mktemp)"
trap 'rm -f "$notes"' EXIT
{
  # The changelog section headed "## vX.Y.Z — date", up to the next heading of that level.
  if [ -f "$changelog" ]; then
    awk -v tag="$tag" '
      $0 ~ "^## " { if (found) exit; if ($2 == tag) { found = 1; next } }
      found { print }
    ' "$changelog"
  fi
  echo
  echo "## Images"
  echo
  echo "| Image | Reference |"
  echo "| --- | --- |"
  for row in "${rows[@]}"; do
    [[ "$row" == *=ghcr.io/*@sha256:* ]] || { echo "Not <label>=<reference with digest>: $row" >&2; exit 2; }
    echo "| ${row%%=*} | \`${row#*=}\` |"
  done
} >"$notes"

flags=(--draft --verify-tag --generate-notes --title "$title $tag" --notes-file "$notes")
# Generated notes start at the previous release of the same kind: a release after the previous
# release, a test release after the previous tag of any kind.
git fetch -q --tags origin 2>/dev/null || true
if [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  previous="$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude 'v*-*' "$tag^" 2>/dev/null || true)"
else
  previous="$(git describe --tags --abbrev=0 --match 'v[0-9]*' "$tag^" 2>/dev/null || true)"
fi
[ -n "$previous" ] && flags+=(--notes-start-tag "$previous")
# Beta (0.x) and test releases are pre-releases.
if [[ "$version" == 0.* || "$version" == *-* ]]; then flags+=(--prerelease); fi
gh release create "$tag" -R "$repo" "${flags[@]}"
