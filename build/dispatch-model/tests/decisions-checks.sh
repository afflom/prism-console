#!/usr/bin/env bash
# Invoke under ../run-limited. Exit on the first failure.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
check(){
 local label=$1
 shift
 echo "$label"
 if ! "$@" >"build/decisions-$label.log" 2>&1; then
   tail -c650 "build/decisions-$label.log"
   exit 1
 fi
}
runner=(node --max-old-space-size=2450 --expose-gc)
if [[ ${1:-} != --reviewed ]]; then
 check compile "${runner[@]}" bootstrap/decisions.mjs --compile
 check install "${runner[@]}" bootstrap/decisions.mjs
 check loop bash tests/decisions-loop.sh
 check review "${runner[@]}" tests/decisions-review.mjs
fi
check show "${runner[@]}" tests/browser.mjs --decisions-show
check browser "${runner[@]}" tests/browser.mjs --decisions
check restart "${runner[@]}" tests/authoring-restart.mjs --decisions
check rollout "${runner[@]}" tests/rollout.mjs --decisions
check abi "${runner[@]}" tests/decisions-abi.mjs
check handoff "${runner[@]}" tests/authoring-handoff.mjs --decisions
check summary "${runner[@]}" tests/decisions-summary.mjs
