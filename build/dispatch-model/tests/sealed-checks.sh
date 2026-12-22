#!/usr/bin/env bash
# Use ../run-limited. Chromium is isolated by the harness and all identities
# and ledger entries are disposable. Independent review never publishes.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
profile=sealed
if [[ ${1:-} == --protocol ]];then profile=protocol;shift;fi
run=(node --max-old-space-size=2300 --expose-gc)
check(){
 local log="build/$profile-$1.log"
 echo "$1"
 shift
 if ! "$@" >"$log" 2>&1; then tail -c700 "$log"; exit 1;fi
}
case ${1:-} in
 "") check install "${run[@]}" "bootstrap/$profile.mjs" ;;
 --installed|--reviewed) ;;
 *) exit 2 ;;
esac
if [[ ${1:-} != --reviewed ]];then
 check assembly "${run[@]}" tests/statement-assembly.mjs --"$profile"
 check loop bash tests/compose-loop.sh --"$profile"
 check review "${run[@]}" tests/compose-review.mjs --"$profile"
 check restart "${run[@]}" tests/authoring-restart.mjs --"$profile"
 check browser "${run[@]}" tests/browser.mjs --"$profile"
 check handoff "${run[@]}" tests/handoff.mjs --"$profile"
 check integrity "${run[@]}" tests/receipts-integrity.mjs --"$profile"
 if [[ $profile == protocol ]];then
  check transport "${run[@]}" tests/permit-transport.mjs --protocol
  check studio bash tests/statement-studio.sh --protocol
 fi
 check capability "${run[@]}" tests/capability-replay.mjs --"$profile"-seed
 check rollout "${run[@]}" tests/rollout.mjs --"$profile"-seed
fi
check host "${run[@]}" tests/host-rules.mjs --"$profile"
"${run[@]}" tests/sealed-summary.mjs --"$profile"
