#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node bootstrap/diagnostics-model.mjs >build/diagnostics-install.log 2>&1 || { tail -c 480 build/diagnostics-install.log; exit 1; }
node tests/diagnostics-review.mjs >build/diagnostics-review.log 2>&1 || { head -c 480 build/diagnostics-review.log; exit 1; }
cat build/diagnostics-review.log
