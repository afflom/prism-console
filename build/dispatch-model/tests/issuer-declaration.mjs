// Reproduce the two runtime claims from independently pinned observations.
// No installation, signing, publisher receipts or release authority.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';

const args=process.argv.slice(2);
const indexes=new Map([
 ['issuer-transport','a3332c8f233aa90f75b6b46f63d658d62781997d38fef63a92f8ba4e6b1be8d5'],
 ['shared-browser','df1a0f4980ccbae7ee4a10133bfa9b123ff0ef81c998369b792554f1da54cb09'],
 ['combined-browser','ea1ed1f199d15a3adbcd87fc52eb9b58059eeca599c00ee7f4da87c6ff302ec4']
]);
const label=args[0]?.startsWith('--')?args.shift().slice(2):'issuer-transport';
assert.ok(indexes.has(label)&&[1,2].includes(args.length)&&args.every(a=>!a.startsWith('--')),
 'Supply [--shared-browser | --combined-browser] BRIDGE [REPORTS]');
const [bridge,directory]=args,root=resolve(bridge);
const load=name=>import(resolve(root,name+'.mjs'));
const {runtimeReview}=await load('verifier/runtime-interface');
const {compileCoverage,checkObservations}=await load('verifier/compile-coverage');
const sha=data=>createHash('sha256').update(data).digest('hex');
const read=name=>readFileSync(resolve(root,'build',name+'.json'));
const evidence=name=>readFileSync('../../docs/evidence/'+label+'-'+name+'.json');
const measurement=JSON.parse(evidence('measurement'));
const indexBytes=evidence('index');
assert.equal(sha(indexBytes),indexes.get(label));
const index=JSON.parse(indexBytes);
const raw=read(label),image=sha(raw);
assert.equal(image,index.imageSha256);
assert.equal(image,measurement.reviewedChild);
const bundle=JSON.parse(raw);
const body=path=>bundle.assets['/artifacts/'+path+'.json'].bodyText;
const doc=path=>JSON.parse(body(path));
assert.equal(sha(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText),index.edgeSha256);
const pins=index.reports,reports={};
for(const name of ['generation','bindings','fields','isolation','lineage','isolated-generations']){
 const bytes=readFileSync(resolve(directory??'../../docs/evidence/'+label,'review-'+image+'-'+name+'.json'));
 assert.equal(sha(bytes),pins[name],name);
 reports[name]=bytes;
}
const record=name=>JSON.parse(reports[name]);
const source=doc('prism-workspace-source'),library=doc('prism-runtime-library');
const table=doc('uorc-rule-table-v1');
const observations={reports,pins};
checkObservations(raw,source,observations);
for(const key of ['fields','bindings'])assert.equal(record(key).requestsSha256,index.requests[key]);
for(const name of ['fields','bindings','isolation']){
 const row=record(name);
 if(name==='isolation')row[0].denied.splice(row[0].denied.indexOf('child'),1);
 else row.controls.pop();
 // Even re-pinning a broken observation must not rescue it.
 const bytes=Buffer.from(JSON.stringify(row));
 assert.throws(()=>checkObservations(raw,source,{
   reports:{...reports,[name]:bytes},pins:{...pins,[name]:sha(bytes)}
 }),assert.AssertionError);
}
const generation=record('generation'),lineage=record('lineage'),isolated=record('isolated-generations');
assert.equal(generation.sha256,image);
assert.equal(generation.outputs,Object.keys(bundle.assets).length);
assert.deepEqual(Object.keys(generation.targets),doc('console-ui-model').builtInPrisms.map(m=>m.prism));
for(const row of [generation,lineage,isolated])assert.deepEqual(row.engines,['native','portable']);
assert.equal(lineage.generations[0].bundleSha256,image);
assert.equal(lineage.generations[0].kernelSha256,bundle.manifest.sha256);
assert.equal(lineage.generations.length,3);
assert.equal(new Set(lineage.generations.map(g=>g.bundleSha256)).size,3);
for(const key of ['generations','parentRefusals'])assert.deepEqual(isolated[key],lineage[key]);
assert.deepEqual(isolated.denied,record('isolation')[0].denied);
assert.equal(isolated.fetchAttempts,0);
assert.equal(isolated.sourceReadsRefused,3);
assert.equal(isolated.subprocessRefused,true);

const path='/artifacts/runtime-capabilities.json';
const {modelKappa,...base}=source.models[path];
function derive(flags){
 const fields={...base,...flags};
 return {...fields,modelKappa:'blake3:'+Buffer.from(blake3(Buffer.from(canonical(fields)))).toString('hex')};
}
const {boundary,decisions,callbacks}=runtimeReview(bundle);
const coverage={modeledFunctions:boundary.generated,importedOrMixed:boundary.inherited.length,
 inheritedHandlers:Object.keys(library.handlers??{}).length};
assert.equal(coverage.modeledFunctions,library.kernel.functions.length);
const complete=!coverage.importedOrMixed&&!coverage.inheritedHandlers&&
 decisions.counts.modelTargetCallbacks===0&&decisions.counts.genericCallbacks===callbacks.totals.libraryAndMixed;
const flags={inPrismRuntimeComplete:complete&&generation.engines.length===2,
 graphicalAuthoringOnly:complete&&record('bindings').controls.length>0&&record('fields').controls.length>0};
const declaration=Buffer.from(JSON.stringify(derive(flags)));
assert.ok(declaration.equals(Buffer.from(body('runtime-capabilities'))));
assert.equal(sha(declaration),'a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672');
if(directory)assert.ok(declaration.equals(read('runtime-declaration')));
assert.equal(derive(flags).hostToolchainRequired,false);
compileCoverage(raw,source,library,derive(flags),table,{...coverage,...flags},observations);
for(const key of Object.keys(flags)){
 const positive={...flags,[key]:true};
 const altered={...source,models:{...source.models,[path]:derive(positive)}};
 assert.throws(()=>compileCoverage(raw,altered,library,derive(positive),
   {...table,inPrismRuntimeComplete:positive.inPrismRuntimeComplete},
   {...coverage,...positive},observations),/Unreviewed application callbacks/);
}
assert.deepEqual(measurement.capability.failed,['runtime.accepted']);
assert.deepEqual(measurement.admission.engines,generation.engines);
assert.deepEqual(measurement.admission.evaluations.filter(r=>!r.admissible).map(r=>r.rank),[30,32]);
console.log({image,sha256:sha(declaration),bytes:declaration.length,coverage,flags,counts:decisions.counts});
