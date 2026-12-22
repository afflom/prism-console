#!/usr/bin/env bash
# Use the retained fixture harness in a disposable directory. The host adapter
# intercepts every request. No production credentials or deployment access.
set -euo pipefail
cd "$(dirname "$0")/.."
base=$PWD
profile=statements
if [[ ${1:-} == --protocol ]];then profile=protocol;fi
if [[ ${1:-} == --cuts ]];then profile=cuts;fi
dir=$(mktemp -d "$base/build/.statements-studio.XXXXXX")
mkdir "$dir/build"
trap 'rm -- "$dir"/build/*.json && rmdir "$dir/build" "$dir"' EXIT
cp "build/$profile-seed.json" "$dir/build/bundle.json"
(cd "$dir"; node --expose-gc --max-old-space-size=2300 "$base/tests/studio.mjs")
node --input-type=module - "$dir/build" "$profile" <<'NODE'
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {createHash} from 'node:crypto';
import {reviewStudio,reviewQueue,reviewPreview} from './verifier/studio.mjs';
const source=process.argv[2]+'/',profile=process.argv[3];
const read=path=>JSON.parse(readFileSync(path));
const raw=readFileSync(source+'bundle.json'),bundle=JSON.parse(raw);
const bundleSha256=createHash('sha256').update(raw).digest('hex');
const expected=profile==='protocol'?(await import('./verifier/protocol.mjs')).protocolSeed:read('build/'+profile+'-review.json').installation;
assert.equal(expected,bundleSha256);
const policy=read('verifier/policy.json');
const ui=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const ruleTable=JSON.parse(bundle.assets['/artifacts/uorc-rule-table-v1.json'].bodyText).kappa;
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const model=digest(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
assert.equal(model,bundle.manifest.sourceBlake3);
const inspection={bundleSha256,parent:policy.parent,ruleTable,source:model,bundleBlake3:digest(raw)};
const [studio,queue,preview]=['studio','queue','preview'].map(k=>read(source+k+'-report.json'));
const ids=[reviewStudio(studio,inspection,ui,policy),reviewQueue(queue,studio,bundle,ui),reviewPreview(preview,queue,studio,ui,inspection)];
writeFileSync('build/'+profile+'-studio.json',JSON.stringify({bundleSha256,ids,scope:preview.scope,
  previewEvents:preview.events,interceptedDeployments:preview.blocked},null,2)+'\n');
console.log('Independently reviewed',ids);
NODE
