#!/usr/bin/env bash
set -euo pipefail
# Run in the exact app checkout. Recover partial pushes only when both aliases agree.
inspect() {
  local result
  if result=$(docker buildx imagetools inspect "$1" 2>&1); then
    awk '/^Digest:/ {print $2;exit}' <<<"$result" | grep -Ex 'sha256:[a-f0-9]{64}'
  elif [[ "$result" == *"not found"* || "$result" == *"MANIFEST_UNKNOWN"* ]]; then
    echo absent
  else
    echo "$result" >&2
    return 1
  fi
}
git fetch origin tag "$TAG"
test "$(git rev-parse "$TAG^{commit}")" = "$GITHUB_SHA"
scripts=$(cd "$(dirname "$0")" && pwd)
: > ../images
jq -e 'type=="array" and length>0' <<<"$IMAGES" >/dev/null
while read -r spec; do
  name=$(jq -er .name <<<"$spec")
  file=$(jq -r '.file // "Dockerfile"' <<<"$spec")
  target=$(jq -r '.target // empty' <<<"$spec")
  ref="ghcr.io/$GITHUB_REPOSITORY_OWNER/$name"
  digest=$(inspect "$ref:${TAG#v}")
  commit_digest=$(inspect "$ref:sha-$GITHUB_SHA")
  if [[ "$digest" == absent && "$commit_digest" == absent ]]; then
    "$scripts/release-images.sh" --tag "$TAG" --image "$name=$file${target:+:$target}" | cut -d' ' -f2 >> ../images
  elif [[ "$digest" == "$commit_digest" && "$digest" != absent ]]; then
    echo "$ref:${TAG#v}@$digest" >> ../images
  else
    echo "Conflicting or incomplete image tags for $ref" >&2
    exit 1
  fi
done < <(jq -c '.[]' <<<"$IMAGES")
printf '\n## Images\n' >> ../notes.md
# shellcheck disable=SC2016
sed 's/^/- `/;s/$/`/' ../images >> ../notes.md
"$scripts/finish.sh"
