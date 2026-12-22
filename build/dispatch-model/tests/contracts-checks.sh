#!/usr/bin/env bash
# Run under ../run-limited. --reviewed checks retained observations only.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
profile=contracts
installer=edit-contracts
args=()
if [[ ${1:-} == --forms ]]; then
  profile=forms
  installer=forms
  args=(--forms)
  shift
fi
check(){
 local label=$1 log="build/$profile-$1.log"
 shift
 echo "$label"
 if ! "$@" >"$log" 2>&1; then
   tail -c700 "$log"
   exit 1
 fi
}
runner=(node --max-old-space-size=2400 --expose-gc)
case ${1:-} in
 '')
   check compile "${runner[@]}" "bootstrap/$installer.mjs" --compile
   check install "${runner[@]}" "bootstrap/$installer.mjs"
   check loop bash tests/contracts-loop.sh "${args[@]}"
   check review "${runner[@]}" tests/contracts-review.mjs "${args[@]}"
   check restore bash tests/contracts-restore.sh "${args[@]}"
   check abi "${runner[@]}" "tests/$profile-abi.mjs"
   check flow "${runner[@]}" tests/contracts-flow.mjs "${args[@]}"
   if [[ $profile == forms ]]; then check testnet bash tests/forms-testnet.sh; fi
   check browser "${runner[@]}" tests/browser.mjs "--$profile"
   ;;
 --reviewed) ;;
 *) echo 'Use [--forms] [--reviewed] or omit for the contracts run.' >&2; exit 2 ;;
esac
check summary "${runner[@]}" tests/contracts-summary.mjs "${args[@]}"
