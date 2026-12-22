#!/usr/bin/env bash
# Disposable signatures, simulated ledger. Keep only the reviewed totals.
set -euo pipefail
cd "$(dirname "$0")/.."
base=$PWD
dir=$(mktemp -d "$base/build/.cuts.XXXXXX")
mkdir "$dir/build"
trap 'rm -f -- "$dir"/build/*.json && rmdir "$dir/build" "$dir"' EXIT
cp build/cuts-seed.json "$dir/build/bundle.json"
(cd "$dir"; node --expose-gc --max-old-space-size=2300 "$base/tests/transactions.mjs")
node --input-type=module - "$dir/build" <<'NODE'
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {inspectStaging} from './verifier/staging.mjs';
import {cutSeed} from './verifier/browser-release.mjs';
const read=name=>JSON.parse(readFileSync(process.argv[2]+'/'+name+'.json'));
const report=inspectStaging(read('bundle'),read('stage-report'),read('stage-envelope'));
assert.equal(report.bundleSha256,cutSeed);
assert.equal(report.refused,1);
writeFileSync('build/cuts-transactions.json',JSON.stringify(report,null,2)+'\n');
NODE
