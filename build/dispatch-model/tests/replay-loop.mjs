// Offline MCP client, no external ledger writes or access to the verifier.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,boot} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {edits as original,bootstrap as prior,parameters} from './replay-inputs.mjs';
import {define,apply,bootstrap as installation,profile} from './contracts-inputs.mjs';
const trial=process.argv.includes('--receipts')?'receipts':profile==='forms'?'forms':'replay';
const {edits,bootstrap}=trial==='receipts'?await import('./receipts-inputs.mjs'):
 trial==='forms'?{edits:[define,apply],bootstrap:installation}:{edits:original,bootstrap:prior};
const sha=x=>createHash('sha256').update(x).digest('hex');
const seed=readFileSync('build/'+trial+'-seed.json'),doc=JSON.parse(seed);
assert.equal(sha(seed),bootstrap);
assert.equal(process.permission.has('child'),false);
for(const path of ['verifier','bootstrap','build/'+trial+'-child.json','build/source.json'])
 assert.equal(process.permission.has('fs.read',path),false);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const portable=process.argv.includes('--portable');
const run=await boot(host,d.wasmBytes,d.assets,portable);
const rpc=async(tool,input)=>{
 const r=await run(input,tool);
 if(r.isError)throw Error(tool+' '+r.structuredContent.code);
 return r.structuredContent;
};
const context={view:'bundle',expectedSource:doc.manifest.sourceBlake3,edits};
let payload;
if(portable){
 payload=JSON.parse(readFileSync(0,'utf8'));
 assert.deepEqual(payload.revision.checkpoint.operations,edits);
}else{
 const draft=await rpc('prism_compile',{action:'rebuild_workspace',context});
 payload=parameters(draft);
 console.log('Child',sha(JSON.stringify(draft.bundle)),draft.kernel.sha256);
 console.log('Request',JSON.stringify(payload));
 assert.equal(draft.releaseReady,false);
}
const result=await rpc('prism_verify_testnet',payload);
console.log('Observed',JSON.stringify(result));
assert.equal(result.allPassed,true);
assert.equal(result.replay.matched,true);
assert.equal(result.userAdmissible,true);
assert.equal(result.releaseReady,false);
assert.equal(result.standards.allPassed,false);
assert.equal(result.plantedDefectsCaught,52);
for(const k of ['sourceBlake3','bundleBlake3','kernelSha256','checkpointBlake3','reviewSubjectBlake3'])assert.equal(result[k],payload.revision[k]);
assert.equal(capturedPosts.length,0);
console.log(portable?'portable':'native','Graph verified. Release held.');
