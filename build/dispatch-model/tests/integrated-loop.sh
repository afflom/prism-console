#!/usr/bin/env bash
set -euo pipefail
node --permission --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/publication-loop.mjs \
 --allow-fs-read=tests/workspace-inputs.mjs --allow-fs-read=tests/audit-inputs.mjs --allow-fs-read=tests/integrated-inputs.mjs --allow-fs-read=tests/publication-inputs.mjs --allow-fs-read=tests/sequence.mjs \
 --allow-fs-read=package.json --allow-fs-read=build/integrated-seed.json --allow-fs-write=build/integrated-child.json \
 tests/publication-loop.mjs --integrated
