#!/usr/bin/env bash
set -euo pipefail
node --permission --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/combined.mjs \
 --allow-fs-read=tests/sequence.mjs --allow-fs-read=package.json --allow-fs-read=build/combined.json tests/combined.mjs
