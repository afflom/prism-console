#!/usr/bin/env bash
# Run inside ../run-limited. No writes outside the local development directory.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
run=(node --max-old-space-size=2300 --expose-gc)
if [[ ${1:-} != --installed ]]; then
 "${run[@]}" bootstrap/statements.mjs > build/statements-install.log
fi
"${run[@]}" tests/statement-assembly.mjs
"${run[@]}" tests/route-statements.mjs --browser
for engine in native portable;do
 "${run[@]}" --permission --allow-fs-read=tests/rollout.mjs --allow-fs-read=tests/runtime.mjs --allow-fs-read=package.json \
  --allow-fs-read=build/statements-seed.json tests/rollout.mjs read build/statements-seed.json "$engine" reproduce statements >"build/statements-$engine.json"
done
cmp build/statements-native.json build/statements-portable.json
node --input-type=module - <<'NODE'
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=k=>JSON.parse(readFileSync('build/statements-'+k+'.json'));
const {bundle,executed,assets,refusals}=get('native'),review=get('review');
assert.equal(bundle,review.installation);
assert.deepEqual([executed,assets,refusals.length,review.refused,review.browserRefused],[81,42,4,27,24]);
console.log('Exact cold rebuild on both engines',bundle,executed,'transitions. Release held.');
NODE
