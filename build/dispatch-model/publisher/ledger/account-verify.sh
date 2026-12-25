#!/bin/bash
# Keep observations separate from the source tree and from every prior run.
# Run from the dispatch model directory with its pinned validator toolchain.
set -euo pipefail
umask 077
if [[ $# -ne 4 ]] || [[ "$1" != --full && "$1" != --browser ]]; then
  echo 'Usage: bash publisher/ledger/account-verify.sh --browser|--full bundle.json receipt.json fresh-directory' >&2
  exit 64
fi
mode=$1
root=$PWD
mkdir -m700 -- "$4"
out=$(realpath -- "$4")
mkdir "$out/build"
cp -- "$2" "$out/build/bundle.json"
cp -- "$3" "$out/build/receipt.json"
cp -a tests "$out/tests"
for path in package.json package-lock.json verifier bootstrap; do
  ln -s "$root/$path" "$out/$path"
done
if [[ "$mode" == --full ]]; then
  inputs=$(realpath -- "${PRISM_PUBLIC_APP_DIR:?expected the pinned source and runtime library directory}")
  cp -a "$(realpath node_modules)" "$out/node_modules"
else
  ln -s "$root/node_modules" "$out/node_modules"
fi
cd "$out"
node "$root/publisher/ledger/account-observations.mjs"
if [[ "$mode" == --browser ]]; then exit 0; fi
node verifier/account-standards.mjs "$inputs"
pin=$(node -p "require('./build/workspace-review.json').reviewedChild")
node --expose-gc --max-old-space-size=2220 verifier/account-capability.mjs build/bundle.json "$pin" \
  build/capability-conformance-transcript.json build/capability-observations.json build/capability-report.json
node "$root/publisher/ledger/account-evidence.mjs"
finalPin=$(node -p "require('./build/independent-review/review-request.json').finalBundleSha256")
node "$root/publisher/ledger/account-handoff.mjs" build "$finalPin" build/unsigned-scm-handoff.json
