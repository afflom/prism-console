#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sed -n 's/^Request //p' build/replay-loop.log | bash tests/replay-loop.sh --portable
