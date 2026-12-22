#!/usr/bin/env bash
# One restricted MCP checkpoint restores seven definitions. The generated
# compiler resolves verifier subjects in its child. No local upgrade in between.
set -euo pipefail
cd "$(dirname "$0")/.."
run_check(){
 local name=$1
 shift
 printf '%s\n' "$name"
 if ! "$@" >"build/$name.log" 2>&1; then tail -c 550 "build/$name.log";exit 1; fi
}
run_check workspace-loop bash tests/workspace-loop.sh
run_check workspace-subjects node tests/subject-abi.mjs
run_check workspace-review node tests/combined-review.mjs --workspace
