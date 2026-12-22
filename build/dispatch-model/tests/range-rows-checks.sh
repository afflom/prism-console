#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
run=(node --max-old-space-size=2400 --expose-gc)
case ${1:-} in
 '') "${run[@]}" bootstrap/range-rows.mjs
    "${run[@]}" tests/range-rows.mjs --review
    "${run[@]}" tests/range-rows.mjs
    "${run[@]}" tests/range-rows.mjs --portable
    "${run[@]}" tests/recovery-probe.mjs --range-rows
    "${run[@]}" tests/recovery-probe.mjs --range-rows --portable ;;
 --reviewed) ;;
 *) exit 2 ;;
esac
"${run[@]}" tests/range-rows.mjs --summary
