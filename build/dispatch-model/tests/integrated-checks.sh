#!/usr/bin/env bash
# Use ../run-limited bash tests/integrated-checks.sh in dispatch-model.
# All asset, ledger and installation activity stays in the test fixture.
set -euo pipefail
cd "$(dirname "$0")/.."
run_check(){
 local name=$1
 shift
 printf '%s\n' "$name"
 if ! "$@" >"build/integrated-$name.log" 2>&1; then
   tail -c 520 "build/integrated-$name.log"
   exit 1
 fi
}
if [[ ${1:-} != --reviewed ]]; then
 run_check loop bash tests/integrated-loop.sh
 run_check review node tests/combined-review.mjs --integrated
fi
run_check inspect node tests/workspace-inspect.mjs --integrated
run_check standards-status node tests/standards-status.mjs --integrated
run_check stage node tests/stage.mjs --integrated
run_check restart node tests/authoring-restart.mjs --integrated
run_check handoff node tests/authoring-handoff.mjs --integrated
run_check boundary node tests/integrated-boundary.mjs
run_check browser node tests/browser.mjs --integrated
