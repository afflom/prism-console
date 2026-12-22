#!/usr/bin/env bash
set -euo pipefail
ulimit -c 0
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! "$@" >"build/components-$stage.log" 2>&1;then
   head -c 420 "build/components-$stage.log"
   tail -c 220 "build/components-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --reviewed ]];then
 check install node bootstrap/assembly-rules.mjs --components
 check review node tests/components-review.mjs
fi
for suite in stage standards-status testnet component rollout;do
 check "$suite" node --max-old-space-size=2500 --expose-gc "tests/$suite.mjs" --components
done
