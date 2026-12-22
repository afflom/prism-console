#!/usr/bin/env bash
# Feed the native revision to a fresh portable engine with the same minimal file grant.
set -euo pipefail
cd "$(dirname "$0")/.."
bash tests/replay-loop.sh --forms >build/forms-native.log 2>&1 || { tail -c500 build/forms-native.log;exit 1; }
sed -n 's/^Request //p' build/forms-native.log | bash tests/replay-loop.sh --forms --portable >build/forms-portable.log 2>&1 ||
 { tail -c500 build/forms-portable.log;exit 1; }
cmp <(grep '^Observed ' build/forms-native.log) <(grep '^Observed ' build/forms-portable.log)
tail -1 build/forms-native.log
tail -1 build/forms-portable.log
