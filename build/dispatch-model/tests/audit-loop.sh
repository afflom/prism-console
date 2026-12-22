#!/usr/bin/env bash
set -euo pipefail
node --permission --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/publication-loop.mjs \
 --allow-fs-read=tests/audit-inputs.mjs --allow-fs-read=package.json --allow-fs-read=build/audit-seed.json \
 --allow-fs-write=build/audit-child.json tests/publication-loop.mjs --audit
