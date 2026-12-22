#!/usr/bin/env bash
# Run under ../run-limited. Every generation is offline and uses a separate process.
set -euo pipefail
cd "$(dirname "$0")/.."
ulimit -c 0
check(){
 local log="build/context-parts-$1.log"
 echo "$1"
 shift
 if ! "$@" >"$log" 2>&1;then
   head -c350 "$log";tail -c550 "$log";exit 1
 fi
}
run=(node --max-old-space-size=2400 --expose-gc)
case ${1:-} in
 '')
   check install "${run[@]}" bootstrap/context-parts.mjs
   check native bash tests/context-parts-loop.sh
   check review "${run[@]}" tests/context-parts-review.mjs
   check portable bash tests/context-parts-loop.sh --portable
   ;;
 --reviewed) ;;
 *) echo 'Use --reviewed for saved observations, or omit the argument to regenerate.' >&2; exit 2 ;;
esac
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {capacity} from './tests/plan-capacity.mjs';
const read=file=>readFileSync('build/context-parts-'+file);
const raw=read('seed.json'),review=JSON.parse(read('review.json'));
const parent=JSON.parse(readFileSync('build/relation-summary.json'));
const {after,observations:[self,full]}=review;
assert.deepEqual(capacity(raw),after);
assert.equal(parent.bundle,review.parent.bundle);
assert.equal(parent.releaseReady,false);
assert.equal(review.releaseReady,false);
assert.equal(after.bundle,self.bundle);
assert.equal(JSON.parse(raw).manifest.sha256,self.kernel);
assert.notEqual(self.subject,full.subject);
assert.ok(full.contextBytes>65536&&after.largest<65536);
const expected=['Self '+self.bundle,'Full '+full.bundle+' '+full.kernel+' '+full.contextBytes,'Restored '+full.bundle];
for(const name of ['native','portable']){
 assert.deepEqual(read(name+'.log').toString().trim().split('\n'),expected);
}
const live=JSON.parse(read('live.json')),doc=JSON.parse(raw);
assert.equal(live.workspace.policyPinMatches,true);
assert.equal(live.workspace.version,live.compiler.specVersion);
assert.equal(live.workspace.revision,JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText).parentRevision);
const {tools}=JSON.parse(doc.assets['/mcp-manifest.json'].bodyText),additions={};
for(const [name,values] of Object.entries(live.interface)){
 const schema=tools.find(tool=>tool.name===name).inputSchema.properties;
 const fields=schema.action?.enum??Object.keys(schema);
 assert.deepEqual(fields.filter(x=>values.includes(x)),values);
 additions[name]=fields.filter(x=>!values.includes(x));
}
assert.deepEqual(additions,{prism_compile:['rebuild_workspace'],prism_verify_testnet:['revision'],
 prism_workspace_draft:['save_revision','open_revision','build_revision','preview_revision']});
const report={...review,liveRevision:live.workspace.revision,liveVersion:live.workspace.version,additions,scope:'Offline capacity and reproduction check. All sixteen contract slots occupied in the stress test.',
 engines:['native','portable'],remainingBundleBytes:8388607-raw.length,earlierRelationSubject:parent.subject};
writeFileSync('build/context-parts-summary.json',JSON.stringify(report,null,2)+'\n');
console.log('Both engines reproduced',self.bundle,'and the',full.contextBytes,'byte operating context. Release held.');
JS
