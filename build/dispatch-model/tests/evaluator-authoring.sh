#!/usr/bin/env bash
set -euo pipefail
ulimit -c 0
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! "$@" >"build/evaluator-$stage.log" 2>&1;then
   head -c 475 "build/evaluator-$stage.log"
   tail -c 180 "build/evaluator-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --generated ]];then check loop bash tests/evaluator-loop.sh;fi
check edit-review node tests/evaluator-edit-review.mjs
check restart node --max-old-space-size=2500 tests/authoring-restart.mjs --evaluator
check browser node --max-old-space-size=2500 tests/browser.mjs --evaluator
