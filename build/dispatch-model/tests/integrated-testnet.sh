#!/usr/bin/env bash
# Disposable Testnet and cold slot checks only. Requires the integrated inspection.
set -euo pipefail
cd "$(dirname "$0")/.."
for suite in testnet rollout;do
 echo "$suite"
 if ! node "tests/$suite.mjs" --integrated >"build/integrated-$suite.log" 2>&1;then
   tail -c 550 "build/integrated-$suite.log"
   exit 1
 fi
done
node tests/integrated-summary.mjs
