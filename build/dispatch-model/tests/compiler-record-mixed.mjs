// Exercise the slot order when a different workspace operation adds a kernel
// function between two edits to protected compiler records.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import compilerRecords from '../models/compiler-release-lineage.json' with {type:'json'};
import {boot,loadHost} from './runtime.mjs';
import {gate,rule} from './testnet-policy-inputs.mjs';
import {reviewWorkspaceObservation} from '../verifier/workspace-observation.mjs';
import {installFactor} from '../verifier/factor.mjs';

const base=readFileSync('build/testnet-receipt-editor-seed.json'),doc=JSON.parse(base);
const ops=[compilerRecords[0],gate,rule,compilerRecords[1]];
const asset=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
const source=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
for(const invalid of [compilerRecords[1].value,{...compilerRecords[0].value,columns:['absent']},
 {...compilerRecords[0].value,source:'compiler.editOne'},{...compilerRecords[0].value,layouts:['self-approved']}]){
 assert.throws(()=>installFactor(source,lib,invalid));
}
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const engines=[];
for(const portable of [false,true]){
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const r=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource:doc.manifest.sourceBlake3,edits:ops}});
 assert.ok(!r.isError,r.structuredContent?.code);
 const {bundle,checkpoint}=r.structuredContent;
 assert.deepEqual(checkpoint.operations,ops);
 const bytes=Buffer.from(JSON.stringify(bundle));
 const report=reviewWorkspaceObservation(base,undefined,ops,bytes);
 assert.equal(report.assembly.functions,829);
 assert.equal(report.assembly.recordBindings[0].dependencyLayout,report.assembly.recordBindings[1].previousLayout);
 const slots=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel.functions;
 assert.deepEqual(slots.slice(-3).map(f=>f.service),['compiler.record.CompilerIdentity','compiler.custom.RollbackReview.NoPendingRollback','compiler.record.KernelIdentity']);
 engines.push({engine:portable?'portable':'native',bundle:report.reviewedChild,kernel:report.kernel});
 globalThis.gc?.();
}
assert.equal(engines[0].bundle,engines[1].bundle);
writeFileSync('build/compiler-record-mixed.json',JSON.stringify({operations:ops,engines,functions:829,assets:42,releaseReady:false},null,2)+'\n');
