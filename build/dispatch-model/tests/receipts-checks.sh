#!/usr/bin/env bash
# Run with ../run-limited. No external credentials or publisher writes.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
check(){
 local log="build/receipts-$1.log"
 echo "$1"
 shift
 if ! node --max-old-space-size=2400 --expose-gc "$@" >"$log" 2>&1;then
   tail -c700 "$log"
   exit 1
 fi
}
case ${1:-} in
 '')
   check compile bootstrap/receipts.mjs --compile
   check install bootstrap/receipts.mjs
   check review tests/receipts-review.mjs
   check restart tests/authoring-restart.mjs --receipts
   check native tests/receipts-integrity.mjs
   check portable tests/receipts-integrity.mjs --portable
   check rollout tests/rollout.mjs --receipts
   check browser tests/handoff.mjs --receipts
   bash tests/receipts-testnet.sh
   ;;
 --reviewed) ;;
 *) echo 'Omit the argument for a full run or use --reviewed to check saved observations.' >&2; exit 2 ;;
esac
check summary tests/receipts-summary.mjs
