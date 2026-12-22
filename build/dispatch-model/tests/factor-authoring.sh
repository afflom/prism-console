#!/usr/bin/env bash
set -euo pipefail
ulimit -c 0
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! "$@" >"build/factor-$stage.log" 2>&1;then
   head -c 475 "build/factor-$stage.log"
   tail -c 180 "build/factor-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --generated ]];then check loop bash tests/factor-loop.sh;fi
check review node --max-old-space-size=2500 tests/factor-review.mjs
check restart node --max-old-space-size=2500 tests/authoring-restart.mjs --factor
check browser node --max-old-space-size=2500 tests/browser.mjs --factor
