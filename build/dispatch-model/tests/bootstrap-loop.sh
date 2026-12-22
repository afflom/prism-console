#!/usr/bin/env bash
# Candidate only. Run from dispatch-model with ../run-limited bash tests/bootstrap-loop.sh.
# No bridge, policy generation, external network, release credentials or publisher writes.
set -euo pipefail
cd "$(dirname "$0")/.."
run_check(){
  local name=$1
  shift
  printf '%s\n' "$name"
  if ! node "$@" >"build/$name.log" 2>&1; then
    tail -c 650 "build/$name.log"
    exit 1
  fi
}
run_check pre build/pre.mjs
run_check authoring tests/authoring.mjs --capture
run_check authoring-review tests/authoring-review.mjs
run_check contract-policy tests/contract-policy.mjs
run_check authoring-integrity tests/authoring-integrity.mjs
run_check authoring-abi tests/authoring-abi.mjs
run_check lowering-abi tests/lowering-abi.mjs
run_check runtime-boundary tests/runtime-boundary.mjs
run_check authoring-restart tests/authoring-restart.mjs
run_check authoring-draft --permission --allow-fs-read=tests/authoring-draft.mjs \
 --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/fixtures.mjs \
 --allow-fs-read=package.json --allow-fs-read=build/bundle.json tests/authoring-draft.mjs
run_check browser-authoring tests/browser.mjs --authoring
run_check authoring-handoff tests/authoring-handoff.mjs
run_check revision-rollout tests/rollout.mjs --revision
