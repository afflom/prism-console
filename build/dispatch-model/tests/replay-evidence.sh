#!/usr/bin/env bash
# Use ../run-limited bash tests/replay-evidence.sh after replay-checks.sh.
# --reviewed rechecks retained fixture observations, never authorizes deployment.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
case ${1:-} in
  '') node tests/factor-probes.mjs --replay ;;
  --reviewed) ;;
  *) echo 'Use --reviewed or omit the argument for a fresh run.' >&2; exit 2 ;;
esac
node tests/replay-evidence.mjs
node tests/replay-journeys.mjs
