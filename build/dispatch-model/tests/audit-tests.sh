#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
run_check(){
 local name=$1
 shift
 printf '%s\n' "$name"
 if ! "$@" >"build/$name.log" 2>&1; then tail -c 530 "build/$name.log";exit 1; fi
}
run_check audit-loop bash tests/audit-loop.sh
run_check audit-abi node tests/audit-abi.mjs
run_check audit-review node tests/combined-review.mjs --audit
run_check audit-registry node tests/audit-registry.mjs
