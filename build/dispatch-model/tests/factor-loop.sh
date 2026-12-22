#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
node --max-old-space-size=2500 --expose-gc --permission --allow-fs-read=tests/runtime.mjs \
 --allow-fs-read=tests/factor-inputs.mjs --allow-fs-read=tests/factor-loop.mjs \
 --allow-fs-read=package.json --allow-fs-read=build/factor-seed.json tests/factor-loop.mjs
