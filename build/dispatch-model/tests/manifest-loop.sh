#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
profile=manifest
if [[ ${1:-} == --policy ]];then profile=policy
elif [[ ${1:-} == --recovery ]];then
 profile=recovery
elif [[ ${1:-} == --records ]];then
 profile=records
elif [[ ${1:-} == --relations ]];then profile=relation;fi
node --max-old-space-size=2400 --expose-gc --permission --allow-fs-read=package.json \
  --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/fixtures.mjs --allow-fs-read=tests/$profile-inputs.mjs \
  --allow-fs-read=tests/manifest-loop.mjs --allow-fs-read=build/$profile-seed.json tests/manifest-loop.mjs "$@"
