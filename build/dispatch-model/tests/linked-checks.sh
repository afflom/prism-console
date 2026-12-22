#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! "$@" >"build/linked-$stage.log" 2>&1;then
   tail -c 550 "build/linked-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --reviewed ]];then
 check install node bootstrap/symbolic-ports.mjs
 check abi node tests/linked-abi.mjs
 check review node tests/linked-review.mjs
fi
for suite in stage standards-status testnet rollout;do
 check "$suite" node "tests/$suite.mjs" --linked
done
check summary node tests/linked-summary.mjs
