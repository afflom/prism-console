#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
node --max-old-space-size=2400 --expose-gc --permission --allow-fs-read=package.json \
 --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/fixtures.mjs --allow-fs-read=tests/context-parts-loop.mjs \
 --allow-fs-read=build/context-parts-seed.json tests/context-parts-loop.mjs "$@"
