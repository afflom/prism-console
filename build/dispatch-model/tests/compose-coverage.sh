#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
run=(node --max-old-space-size=2300 --expose-gc)
"${run[@]}" --permission --allow-fs-read=tests/compose-coverage.mjs --allow-fs-read=tests/runtime.mjs \
  --allow-fs-read=package.json --allow-fs-read=build/compose-seed.json tests/compose-coverage.mjs |
  "${run[@]}" tests/compose-coverage-review.mjs |
  "${run[@]}" tests/compose-execute.mjs
