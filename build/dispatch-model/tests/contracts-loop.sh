#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
profile=contracts
if [[ ${1:-} == --forms ]];then profile=forms;fi
node --max-old-space-size=2400 --expose-gc --permission --allow-fs-read=package.json \
  --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/contracts-inputs.mjs \
  --allow-fs-read=tests/contracts-loop.mjs --allow-fs-read="build/$profile-seed.json" tests/contracts-loop.mjs "$@"
