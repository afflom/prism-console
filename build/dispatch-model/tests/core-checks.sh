#!/usr/bin/env bash
set -euo pipefail
ulimit -c 0
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! node --max-old-space-size=2500 --expose-gc "$@" >"build/core-$stage.log" 2>&1;then
   head -c 420 "build/core-$stage.log"
   tail -c 190 "build/core-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --installed ]];then
 check install bootstrap/core.mjs
fi
check review tests/core-review.mjs
check abi tests/core-abi.mjs
check sections tests/component-sections.mjs --core
check rollout tests/rollout.mjs --core
check stage tests/stage.mjs --core
check standards-status tests/standards-status.mjs --core
