#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
run=(node --max-old-space-size=2400 --expose-gc)
"${run[@]}" --permission --allow-fs-read=tests/policy-alternate.mjs --allow-fs-read=tests/runtime.mjs \
  --allow-fs-read=package.json --allow-fs-read=build/policy-seed.json tests/policy-alternate.mjs |
  "${run[@]}" tests/policy-review.mjs
