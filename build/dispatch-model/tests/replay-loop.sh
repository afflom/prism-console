#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
trial=replay
if [[ ${1:-} == --forms ]];then trial=forms;fi
extra=()
if [[ ${1:-} == --receipts ]];then
 trial=receipts
 extra=(--allow-fs-read=tests/receipts-inputs.mjs)
fi
node "${extra[@]}" --max-old-space-size=2400 --permission --allow-fs-read=package.json --allow-fs-read=tests/fixtures.mjs \
 --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/replay-inputs.mjs --allow-fs-read=tests/replay-loop.mjs \
 --allow-fs-read=tests/contracts-inputs.mjs --allow-fs-read="build/$trial-seed.json" tests/replay-loop.mjs "$@"
