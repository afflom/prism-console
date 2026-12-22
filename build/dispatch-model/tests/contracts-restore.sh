#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
profile=contracts
if [[ ${1:-} == --forms ]]; then profile=forms; fi
pin=$(node -p "require('./build/$profile-review.json').records[2].bundle")
node --max-old-space-size=2400 --expose-gc --permission --allow-fs-read=package.json \
 --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/contracts-inputs.mjs \
 --allow-fs-read=tests/contracts-restore.mjs tests/contracts-restore.mjs "$pin" "$@" <"build/$profile-child.json"
