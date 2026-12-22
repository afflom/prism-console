#!/usr/bin/env bash
# Invoke under ../run-limited. All tools use local fixtures.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
check(){
 local label=$1
 shift
 echo "$label"
 if ! "$@" >"build/replay-$label.log" 2>&1; then
   tail -c700 "build/replay-$label.log"
   exit 1
 fi
}
runner=(node --max-old-space-size=2400 --expose-gc)
if [[ ${1:-} != --reviewed ]]; then
 check compile "${runner[@]}" bootstrap/replay.mjs --compile
 check install "${runner[@]}" bootstrap/replay.mjs
 check loop bash tests/replay-loop.sh
 check review "${runner[@]}" tests/replay-review.mjs
 check portable bash tests/replay-portable.sh
 check integrity "${runner[@]}" tests/replay-integrity.mjs
 check browser "${runner[@]}" tests/handoff.mjs --replay
fi
check divergence "${runner[@]}" tests/replay-divergence.mjs
check rollout "${runner[@]}" tests/rollout.mjs --replay
check summary "${runner[@]}" tests/replay-summary.mjs
