#!/usr/bin/env bash
# Use ../run-limited. Each process exits before starting the next.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
profile=manifest
flag=--manifest-rules
extra=()
if [[ ${1:-} == --records ]];then
 profile=records
 flag=--records
 extra=(--records)
 shift
elif [[ ${1:-} == --relations ]];then
 profile=relation
 flag=--relations
 extra=(--relations)
 shift
fi
check(){
 local log="build/$profile-$1.log"
 echo "$1"
 shift
 if ! "$@" >"$log" 2>&1;then
   head -c350 "$log";tail -c550 "$log";exit 1
 fi
}
run=(node --max-old-space-size=2400 --expose-gc)
case ${1:-} in
 '')
   check install "${run[@]}" bootstrap/$profile.mjs
   check loop bash tests/manifest-loop.sh "${extra[@]}"
   check portable-loop bash tests/manifest-loop.sh "${extra[@]}" --portable
   check review "${run[@]}" tests/manifest-review.mjs "${extra[@]}"
   check browser "${run[@]}" tests/browser.mjs "$flag"
   check restart "${run[@]}" tests/authoring-restart.mjs "$flag"
   check native "${run[@]}" tests/receipts-integrity.mjs "$flag"
   check portable "${run[@]}" tests/receipts-integrity.mjs "$flag" --portable
   ;;
 --reviewed) ;;
 *) echo 'Use --reviewed for saved results, or omit the argument to regenerate.' >&2; exit 2 ;;
esac
if [[ $profile == records ]];then check register "${run[@]}" tests/records-register.mjs;fi
"${run[@]}" tests/manifest-summary.mjs "${extra[@]}"
