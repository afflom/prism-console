#!/usr/bin/env bash
# Run under ../run-limited. The browser uses isolated routes and a fixture directory.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
check(){
 local log="build/recovery-$1.log"
 echo "$1"
 shift
 if ! "$@" >"$log" 2>&1;then head -c350 "$log";tail -c450 "$log";exit 1;fi
}
run=(node --max-old-space-size=2400 --expose-gc)
case ${1:-} in
 '')
   check install "${run[@]}" bootstrap/recovery.mjs
   check loop bash tests/manifest-loop.sh --recovery
   check review "${run[@]}" tests/manifest-review.mjs --recovery
   check native "${run[@]}" tests/recovery-probe.mjs
   check portable "${run[@]}" tests/recovery-probe.mjs --portable
   check portable-loop bash tests/manifest-loop.sh --recovery --portable
   check browser "${run[@]}" tests/handoff.mjs --recovery
   ;;
 --reviewed) ;;
 *) echo 'Use --reviewed to check saved results, or omit the argument to regenerate.' >&2;exit 2 ;;
esac
"${run[@]}" tests/recovery-summary.mjs
