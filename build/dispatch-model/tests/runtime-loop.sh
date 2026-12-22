#!/usr/bin/env bash
# Development only. Run from dispatch-model with ../run-limited bash tests/runtime-loop.sh.
# The public MCP client can read a pinned bundle and its harness.
set -euo pipefail
cd "$(dirname "$0")/.."
node tests/assembly-review.mjs
node tests/assembly-abi.mjs
node --permission --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/assembly-loop.mjs \
 --allow-fs-read=package.json --allow-fs-read=build/assembly-trial.json tests/assembly-loop.mjs
