#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node --permission --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/plan-inputs.mjs \
 --allow-fs-read=tests/plan-loop.mjs --allow-fs-read=package.json --allow-fs-read=build/plan-seed.json \
 --allow-fs-write=build/plan-child.json tests/plan-loop.mjs
