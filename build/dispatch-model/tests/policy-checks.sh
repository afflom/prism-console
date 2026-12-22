#!/usr/bin/env bash
# Use ../run-limited bash tests/policy-checks.sh to replay the offline trial.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
run=(node --max-old-space-size=2400 --expose-gc)
check(){
 local log="build/policy-$1.log"
 echo "$1"
 shift
 if ! "$@" >"$log" 2>&1;then tail -c700 "$log";exit 1;fi
}
case ${1:-} in
 '')
   check install "${run[@]}" bootstrap/policy.mjs
   check loop bash tests/manifest-loop.sh --policy
   check review "${run[@]}" tests/manifest-review.mjs --policy
   check baseline "${run[@]}" tests/recovery-probe.mjs --policy --baseline
   check probe "${run[@]}" tests/recovery-probe.mjs --policy
   check portable-probe "${run[@]}" tests/recovery-probe.mjs --policy --portable
   check integrity "${run[@]}" tests/receipts-integrity.mjs --policy
   check browser "${run[@]}" tests/browser.mjs --policy
   check portable-loop bash tests/manifest-loop.sh --policy --portable
   check restart "${run[@]}" tests/authoring-restart.mjs --policy
   check alternate bash tests/policy-alternate.sh
   check rollout "${run[@]}" tests/rollout.mjs --policy
   ;;
 --reviewed) ;;
 *) exit 2 ;;
esac
"${run[@]}" tests/policy-summary.mjs
