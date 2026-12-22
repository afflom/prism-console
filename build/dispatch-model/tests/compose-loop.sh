#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
profile=compose
if [[ ${1:-} == --protocol ]];then profile=protocol;fi
if [[ ${1:-} == --sealed ]];then profile=sealed;fi
if [[ ${1:-} == --route ]];then profile=route;fi
if [[ ${1:-} == --interface ]];then profile=interface;fi
extra=()
if [[ $profile == protocol ]];then extra+=(--allow-fs-read=tests/sealed-inputs.mjs);fi
node --max-old-space-size=2400 --expose-gc --permission --allow-fs-read=package.json \
 "${extra[@]}" --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/$profile-inputs.mjs \
 --allow-fs-read=tests/compose-loop.mjs --allow-fs-read=build/$profile-seed.json tests/compose-loop.mjs "$@"
