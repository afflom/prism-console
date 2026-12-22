#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
check(){
 local label=$1
 shift
 echo "$label"
 if ! "$@" >"build/measure-$label.log" 2>&1; then
   tail -c650 "build/measure-$label.log"
   exit 1
 fi
}
runner=(node --max-old-space-size=2500 --expose-gc)
if [[ ${1:-} != --reviewed ]]; then
 check install "${runner[@]}" bootstrap/measure.mjs
 check abi "${runner[@]}" tests/measure-abi.mjs
 check loop bash tests/measure-loop.sh
 check review "${runner[@]}" tests/measure-review.mjs
fi
check show "${runner[@]}" tests/browser.mjs --measure-show
check browser "${runner[@]}" tests/browser.mjs --measure
check restart "${runner[@]}" tests/authoring-restart.mjs --measure
check rollout "${runner[@]}" tests/rollout.mjs --measure
check summary "${runner[@]}" tests/measure-summary.mjs
