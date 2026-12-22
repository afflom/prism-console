#!/usr/bin/env bash
# Run under ../run-limited. Each engine receives only the installed bundle and test harness.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
case ${1:-} in
 '')
   node --max-old-space-size=2400 --expose-gc bootstrap/sparse.mjs >build/sparse-install.log
   node --max-old-space-size=2400 --expose-gc tests/sparse-memory.mjs >build/sparse-memory.log
   node --max-old-space-size=2400 --expose-gc tests/sparse-review.mjs >build/sparse-review.log
   for engine in native portable;do
     node --max-old-space-size=2400 --permission --allow-fs-read=package.json \
       --allow-fs-read=tests/rollout.mjs --allow-fs-read=tests/runtime.mjs \
       --allow-fs-read=build/sparse-seed.json tests/rollout.mjs read build/sparse-seed.json \
       "$engine" reproduce receipts >"build/sparse-$engine.log"
   done
   ;;
 --reviewed) ;;
 *) echo 'Use --reviewed to compare saved results, or omit it for a full run.' >&2; exit 2 ;;
esac
node --input-type=module <<'JS'
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const get=file=>readFileSync('build/sparse-'+file);
const read=file=>JSON.parse(get(file));
const raw=get('seed.json'),review=read('review.json'),memory=read('memory.json'),run=read('native.log');
assert.deepEqual(run,read('portable.log'));
assert.equal(createHash('sha256').update(raw).digest('hex'),review.bundle);
assert.equal(raw.length,review.bytes);
assert.equal(memory.remainingBytes,8388607-raw.length);
assert.equal(memory.rows.length,4);
assert.deepEqual(memory.rows.map(x=>x.bundle),[review.parent,review.parent,review.bundle,review.bundle]);
assert.equal(new Set(memory.rows.map(x=>x.memory)).size,1);
assert.deepEqual([run.bundle,run.kernel,run.assets,run.executed],[review.bundle,review.kernel,review.assets,review.transitions]);
assert.deepEqual([review.byteIdentical,review.releaseReady,run.refusals.length],[true,false,4]);
console.log('Verified',run.bundle,'on both engines,',memory.remainingBytes,'bytes available. Release held.');
JS
