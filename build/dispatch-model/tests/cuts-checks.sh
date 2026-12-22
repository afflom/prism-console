#!/usr/bin/env bash
# Run inside ../run-limited. No remote identity, ledger or publication.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
run=(node --max-old-space-size=2300 --expose-gc)
case ${1:-} in
 "") "${run[@]}" bootstrap/cuts.mjs ;;
 --installed|--reviewed) ;;
 *) exit 2 ;;
esac
if [[ ${1:-} != --reviewed ]];then
 "${run[@]}" tests/statement-assembly.mjs --cuts
 bash tests/cuts-transactions.sh
 "${run[@]}" tests/rollout.mjs --cuts-seed
fi
if [[ ${1:-} != --reviewed ]];then
 "${run[@]}" tests/capability-replay.mjs --cuts-seed
 "${run[@]}" tests/route-statements.mjs --cuts
 bash tests/statement-studio.sh --cuts
fi
"${run[@]}" tests/partitions.mjs
"${run[@]}" tests/cuts-summary.mjs
