#!/usr/bin/env bash
# The portable client receives the request only. Compare results in the reviewer.
set -euo pipefail
cd "$(dirname "$0")/.."
node -p "JSON.stringify(require('./build/receipts-handoff.json').replay.request)" |
 bash tests/replay-loop.sh --receipts --portable >build/receipts-testnet.log 2>&1 ||
 { tail -c500 build/receipts-testnet.log;exit 1; }
tail -1 build/receipts-testnet.log
