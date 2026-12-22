import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot} from './runtime.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import {reviewCompileTargets} from '../verifier/compile-targets.mjs';
import {equivalent} from '../bootstrap/compact-edge.mjs';

const raw=readFileSync('build/runtime-integration.json','utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),'5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b');
const bundle=JSON.parse(raw);
const base=JSON.parse(readFileSync('build/handoff-files-child.json'));
const edge='/artifacts/edge-translator-shim.js';
const program=bundle.assets[edge].bodyText;
equivalent(base.assets[edge].bodyText,program);
assert.throws(()=>equivalent(program,program+'\nthrow Error();'),/changed/);
const host=await loadHost(program);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const models=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).builtInPrisms;
const results=[];
for(const portable of [false,true]){
 const run=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const targets={};
 for(const prismModel of models){
   const result=await run({action:'compile_wasm',prismModel});
   assert.ok(!result.isError);
   const guest=Buffer.from(result.structuredContent.wasmBase64,'base64');
   assert.ok(WebAssembly.validate(guest));
   assert.equal(sha(guest),result.structuredContent.sha256);
   targets[prismModel.prism]=sha(guest);
 }
 assert.equal(Object.keys(targets).length,models.length);
 const reply=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:bundle.manifest.sourceBlake3}});
 assert.ok(!reply.isError,reply.structuredContent?.code);
 assert.ok(JSON.stringify(reply.structuredContent.bundle)===raw,'Installed compiler failed to reproduce its image');
 const report=reviewCompileTargets(raw,reply.structuredContent);
 assert.equal(report.outputs,42);
 results.push({outputs:report.outputs,subject:report.reviewSubjectBlake3,targets});
 console.log(portable?'portable':'native',report.outputs,models.length);
}
assert.deepEqual(results[0],results[1]);
writeFileSync('build/runtime-generation.json',JSON.stringify({sha256:sha(raw),capacity:measureEvidenceCapacity(bundle),
 engines:['native','portable'],...results[0]},null,2)+'\n');
