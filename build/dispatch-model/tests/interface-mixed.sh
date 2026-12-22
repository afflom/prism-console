#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
run=(node --max-old-space-size=2300 --expose-gc)
tmp=$(mktemp build/.interface-mixed.XXXXXX)
trap 'rm -- "$tmp"' EXIT
"${run[@]}" --permission --allow-fs-read=tests/interface-mixed.mjs --allow-fs-read=tests/runtime.mjs \
  --allow-fs-read=package.json --allow-fs-read=build/interface-seed.json tests/interface-mixed.mjs generate > "$tmp"
"${run[@]}" tests/interface-mixed-review.mjs < "$tmp"
"${run[@]}" tests/interface-mixed.mjs exercise < "$tmp"
