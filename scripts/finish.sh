#!/usr/bin/env bash
set -euo pipefail
flags=()
[[ "${TAG##*/}" != *-* ]] || flags+=(--prerelease)
if gh release view "$TAG" --json body -q .body > ../existing; then
  if [[ -f ../images ]]; then
    while read -r image; do grep -Fq "$image" ../existing; done < ../images
  fi
else
  gh release create "$TAG" --verify-tag --notes-file ../notes.md "${flags[@]}"
fi
