import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fixtureDirectory,loadHost,boot} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
const sub='uor://afflom',raw=publicKey.export({format:'jwk'}).x;
const stamp=Buffer.from(JSON.stringify({sub,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const msg='uor1.'+stamp;
const headers={authorization:'Bearer '+msg+'.'+crypto.sign(null,Buffer.from(msg),privateKey).toString('base64url'),'x-uor-draft-key':crypto.randomBytes(32).toString('base64url')};
let generation=0;
async function fresh(doc=bundle,portable=false){
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\n// isolate '+(++generation)+'\n');
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 return boot(host,d.wasmBytes,d.assets,portable,fixtureDirectory({subject:sub,publicKey:{raw},role:'maintainer'}));
}
const request=context=>({action:'rebuild_workspace',context});
const compile=async(call,ctx)=>{
 const res=await call(request(ctx));assert.ok(!res.isError,JSON.stringify(res.structuredContent.code));return res.structuredContent
};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const doc=(b,id)=>JSON.parse(b.assets['/artifacts/'+id+'.json'].bodyText);
const base=bundle.manifest.sourceBlake3,call=await fresh();
const columns=['scalars','containers'],op='defineProjection';
const change={op,value:{contract:'expression.dispatch.v1',columns}};
const bad=async(edits,code)=>{
 const r=await call(request({view:'bundle',expectedSource:base,edits}));
 assert.equal(r.isError,true);assert.equal(r.structuredContent.code,code);
};
for(const invalid of [
 {...change,slot:442},{...change,service:'compiler.generate'},
 {op,value:{...change.value,layouts:[]}},{op,value:{...change.value,contract:'admission.evaluate'}}
])await bad([invalid],'INVALID_PROJECTION_CONTRACT');
for(const invalid of [columns.slice().reverse(),[...columns,'memory'],['memory',{'$observe':['run']},'transition','evaluation'],['constructor',...columns.slice(1)]])
 await bad([{op,value:{...change.value,columns:invalid}}],'INVALID_EXPORT_COLUMNS');
await bad([change,change],'STALE_PROJECTION_TARGET');
assert.equal(capturedPosts.length,0);
console.log('Rejected nine invalid or duplicate updates before storage');
const plan=await compile(call,{view:'edit',edits:[change],expectedSource:base});
assert.equal(plan.releaseReady,false);
const save=await call(plan.save.arguments,plan.save.name,'tools/call',headers);
assert.ok(!save.isError);assert.ok(save.structuredContent.sealed&&save.structuredContent.durable);
assert.equal(capturedPosts.length,1);
const resume=await fresh();
const persisted=await resume(plan.restore.arguments,plan.restore.name,'tools/call',headers);
assert.equal(persisted.structuredContent.rekorUuid,save.structuredContent.rekorUuid);
const checkpoint=JSON.parse(Buffer.from(persisted.structuredContent.contentBase64,'base64'));
assert.deepEqual(checkpoint.operations,[change]);
const restored={view:'bundle',expectedSource:base,checkpoint,checkpointBlake3:plan.checkpointBlake3};
const corrupt=structuredClone(restored);corrupt.checkpoint.operations[0].value.columns.reverse();
const refused=await resume(request(corrupt));assert.equal(refused.isError,true);
const generated=await compile(resume,restored),child=generated.bundle;
assert.equal(generated.releaseReady,false);
assert.equal(child.manifest.sourceBlake3,checkpoint.resultSource);
assert.equal(doc(child,'prism-runtime-library').kernel.functions[442].service,'compiler.expression');
console.log('Cold encrypted fixture recovery',sha(JSON.stringify(child)));
const cold=await fresh(child,true),replay=await compile(cold,{view:'bundle'});
assert.ok(JSON.stringify(replay.bundle)===JSON.stringify(child),'portable mismatch');
console.log('Portable child reproduced its bytes');
const once=await fresh(child);
const next=await compile(once,{view:'bundle',expectedSource:child.manifest.sourceBlake3,
 edits:[{op,value:{contract:'expression.dispatch.v1',columns:['boolean','integer','text','array','object']}}]});
assert.equal(doc(next.bundle,'prism-workspace-source').runtime.expressionPlan.columns.length,5);
assert.notEqual(next.bundle.manifest.sha256,child.manifest.sha256);
const again=await compile(await fresh(next.bundle),{view:'bundle'});
assert.ok(JSON.stringify(again.bundle)===JSON.stringify(next.bundle));
assert.equal(capturedPosts.length,1);
console.log('Second cold revision reproduced',sha(JSON.stringify(next.bundle)));
