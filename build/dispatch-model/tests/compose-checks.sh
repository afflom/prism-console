#!/usr/bin/env bash
# Use ../run-limited bash tests/compose-checks.sh to replay the offline trial.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
profile=compose
if [[ ${1:-} == --route ]]; then profile=route; shift; fi
if [[ ${1:-} == --interface ]]; then profile=interface; shift; fi
run=(node --max-old-space-size=2400 --expose-gc)
check(){
 local log="build/$profile-$1.log"
 echo "$1"
 shift
 if ! "$@" >"$log" 2>&1;then tail -c700 "$log";exit 1;fi
}
case ${1:-} in
 '')
   check install "${run[@]}" "bootstrap/$profile.mjs"
   check loop bash tests/compose-loop.sh "--$profile"
   check review "${run[@]}" tests/compose-review.mjs "--$profile"
   if [[ $profile == compose ]];then
     check baseline "${run[@]}" tests/recovery-probe.mjs --compose --baseline
     check probe "${run[@]}" tests/recovery-probe.mjs --compose
     check portable-probe "${run[@]}" tests/recovery-probe.mjs --compose --portable
     check coverage bash tests/compose-coverage.sh
   else
     if [[ $profile == route ]];then
       check effects "${run[@]}" tests/route-effects.mjs
       check statements "${run[@]}" tests/route-statements.mjs
     else
       check mixed bash tests/interface-mixed.sh
     fi
     check capability "${run[@]}" tests/capability-replay.mjs "--$profile-seed"
   fi
   check integrity "${run[@]}" tests/receipts-integrity.mjs "--$profile"
   check browser "${run[@]}" tests/browser.mjs "--$profile"
   check portable-loop bash tests/compose-loop.sh "--$profile" --portable
   check restart "${run[@]}" tests/authoring-restart.mjs "--$profile"
   check rollout "${run[@]}" tests/rollout.mjs "--$profile-seed"
   ;;
 --reviewed) ;;
 *) exit 2 ;;
esac
"${run[@]}" tests/compose-summary.mjs "--$profile"
