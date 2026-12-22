#!/usr/bin/env bash
# Use ../run-limited bash tests/publication-tests.sh from dispatch-model.
set -euo pipefail
cd "$(dirname "$0")/.."
run_check(){
 local name=$1
 shift
 printf '%s\n' "$name"
 if ! "$@" >"build/$name.log" 2>&1; then tail -c 540 "build/$name.log";exit 1; fi
}
run_check publication-loop bash tests/publication-loop.sh
run_check publication-abi node tests/publication-abi.mjs
run_check publication-review node tests/combined-review.mjs --publication
run_check publication-restart node tests/authoring-restart.mjs --publication
run_check publication-browser node tests/browser.mjs --publication
