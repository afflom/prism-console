#!/usr/bin/env bash
# From dispatch-model use ../run-limited bash tests/read-checks.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! "$@" >"build/read-$stage.log" 2>&1;then
   tail -c 600 "build/read-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --installed ]];then
 check install node bootstrap/read-service.mjs
fi
check loop bash tests/read-loop.sh
check review node tests/read-review.mjs
check abi node tests/read-abi.mjs
check restart node tests/authoring-restart.mjs --readers
