#!/usr/bin/env bash
set -euo pipefail
node --permission --allow-fs-read=tests/runtime.mjs --allow-fs-read=tests/publication-loop.mjs \
 --allow-fs-read=tests/publication-inputs.mjs --allow-fs-read=package.json --allow-fs-read=build/publication.json \
 --allow-fs-write=build/publication-child.json tests/publication-loop.mjs
