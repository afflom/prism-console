#!/usr/bin/env bash
# Start from the pinned read-child, without a publisher or network writes.
set -euo pipefail
cd "$(dirname "$0")/.."
check(){
 local stage=$1
 shift
 echo "$stage"
 if ! "$@" >"build/plan-$stage.log" 2>&1;then
   tail -c 550 "build/plan-$stage.log"
   exit 1
 fi
}
if [[ ${1:-} != --inspected ]];then
 check install node bootstrap/plan.mjs
 check loop bash tests/plan-loop.sh
 check abi node tests/plan-abi.mjs
 check review node tests/plan-review.mjs
 check restart node tests/authoring-restart.mjs --plan
 check browser node tests/browser.mjs --plan
 check inspect node tests/workspace-inspect.mjs --plan
fi
check boundary node tests/integrated-boundary.mjs --plan
check standards-status node tests/standards-status.mjs --plan
check stage node tests/stage.mjs --plan
check handoff node tests/authoring-handoff.mjs --plan
