#!/usr/bin/env bash
set -euo pipefail
ulimit -c 0
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! node --max-old-space-size=2500 --expose-gc "$@" >"build/evaluator-$stage.log" 2>&1;then
   head -c 420 "build/evaluator-$stage.log"
   tail -c 190 "build/evaluator-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --installed && ${1:-} != --reviewed ]];then
 check install bootstrap/evaluator.mjs
fi
if [[ ${1:-} != --reviewed ]];then check review tests/evaluator-review.mjs;fi
check plans tests/plan-abi.mjs --evaluator
check values tests/values-abi.mjs --evaluator
check sections tests/component-sections.mjs --evaluator
check rollout tests/rollout.mjs --evaluator
check stage tests/stage.mjs --evaluator
check standards-status tests/standards-status.mjs --evaluator
