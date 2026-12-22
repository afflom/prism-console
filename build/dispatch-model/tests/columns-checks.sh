#!/usr/bin/env bash
set -euo pipefail
ulimit -c 0
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! node --max-old-space-size=2500 --expose-gc "$@" >"build/columns-$stage.log" 2>&1;then
   tail -c 580 "build/columns-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --reviewed ]];then
 check install bootstrap/column-items.mjs
 check checks tests/column-contracts.mjs
fi
check rollout tests/rollout.mjs --columns
