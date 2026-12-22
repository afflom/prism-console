#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node --permission --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/read-loop.mjs \
 --allow-fs-read=tests/read-inputs.mjs --allow-fs-read=package.json \
 --allow-fs-read=build/read-seed.json --allow-fs-write=build/read-child.json tests/read-loop.mjs
