#!/usr/bin/env bash
set -euo pipefail
ulimit -c 0
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! node --max-old-space-size=2500 --expose-gc "$@" >"build/factor-$stage.log" 2>&1;then
   head -c 420 "build/factor-$stage.log"
   tail -c 190 "build/factor-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --reviewed ]];then check review tests/factor-review.mjs;fi
check inspection tests/factor-inspection.mjs
for suite in adapter-origins driver-register graphical stage standards-status component-sections authoring-handoff rollout testnet;do
 check "$suite" "tests/$suite.mjs" --factor
done
check summary tests/factor-summary.mjs
