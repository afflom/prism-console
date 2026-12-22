// A replacement workspace manager must be able to discover and update a
// running Testnet recorded by the prior manager, using only the owner's ledger.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
const read=id=>readFileSync('build/'+id+'.json');
const review=JSON.parse(read('input-requirements-review'));
const {privateKey,publicKey}=generateKeyPairSync('ed25519'),rawKey=publicKey.export({format:'jwk'}).x;
const sub='uor://afflom',directory=fixtureDirectory({subject:sub,role:'maintainer',publicKey:{raw:rawKey}});
const draftKey=randomBytes(32).toString('base64url'),name='continuity';
const hash=b=>createHash('sha256').update(b).digest('hex');
const ok=r=>{assert.ok(!r.isError,r.structuredContent.code);return r.structuredContent};
async function manager(id,pin){
 const bytes=read(id);assert.equal(hash(bytes),pin);
 const b=JSON.parse(bytes),expectedSource=b.manifest.sourceBlake3;
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const parsed=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,parsed.wasmBytes,parsed.assets,false,directory);
 const claim='uor1.'+Buffer.from(JSON.stringify({sub,publicKeyRaw:rawKey,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const headers={authorization:'Bearer '+claim+'.'+sign(null,Buffer.from(claim),privateKey).toString('base64url'),'x-uor-draft-key':draftKey};
 const draft=args=>call(args,'prism_workspace_draft','tools/call',headers);
 return {
  source:expectedSource,
  async checkpoint(edits,expected){
   const built=ok(await call({action:'rebuild_workspace',context:{expectedSource,view:'bundle',edits}},'prism_compile','tools/call',headers));
   if(expected)assert.equal(hash(JSON.stringify(built.bundle)),expected);
   const saved=ok(await draft({action:'save_revision',edits,expectedSource,expectedCheckpoint:built.checkpointBlake3}));
   assert.equal(saved.sealed,true);
   return {instance:built.bundleBlake3,reference:saved.reference};
  },
  async state(expectedRevision){
   const result=ok(await draft({action:'list',kind:'testnet-instances',...(expectedRevision?{expectedRevision}:{})}));
   return result.instances.find(row=>row.name===name);
  },
  async event(expectedRevision,event,args={}){
   const result=ok(await draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',draftId:name,
    expectedRevision,operations:[{event,...args}]}));
   return result.rekorUuid;
  },
  run(head){return draft({action:'run_testnet',draftId:name,expectedSource,expectedRevision:head,draftState:{owner:sub,head}})}
 };
}
const previous='7b50fedb8874eb08841db1676cdda07cb964fee1ed8826a5d778d7fafd47e041';
const old=await manager('media-target-child',previous);
const first=await old.checkpoint([{op:'setTitle',value:'Previous workspace manager'}]);
const provisioned=await old.event('new','provision',first),started=await old.event(provisioned,'start');
const before=ok(await old.run(started));assert.equal(before.instance,first.instance);
const current=await manager('input-requirements-seed',review.installation.bundle);
assert.notEqual(old.source,current.source);
const reopened=await current.state(started);
assert.equal(reopened.state,'Running');assert.deepEqual(reopened.selected,first);
const writes=capturedPosts.length;
const stale=await current.run(started);
assert.ok(stale.isError,'A checkpoint from another source requires its original manager');
assert.equal(capturedPosts.length,writes);
const next=await current.checkpoint(review.revision.operations,review.revision.bundle);
const upgraded=await current.event(started,'upgrade',next);
const selected=await current.state(upgraded);
assert.equal(selected.state,'Running');assert.deepEqual(selected.selected,next);
const actual=ok(await current.run(upgraded));
assert.equal(actual.instance,next.instance);assert.equal(actual.subject.kernelSha256,review.revision.kernel);
assert.equal(actual.graph.plantedDefectsCaught,52);
const stopped=await current.event(upgraded,'stop'),retired=await current.event(stopped,'retire');
assert.equal((await current.state(retired)).state,'Retired');
writeFileSync('build/testnet-manager-upgrade.json',JSON.stringify({
 priorManager:previous,manager:review.installation.bundle,priorExecutedKernel:before.subject.kernelSha256,
 recoveredState:reopened.state,priorCheckpointRefusal:stale.structuredContent.code,upgradedKernel:actual.subject.kernelSha256,
 upgradedBundle:review.revision.bundle,plantedDefectsCaught:actual.graph.plantedDefectsCaught,finalState:'Retired',
 scope:'Authenticated isolated ledger across two workspace manager versions',releaseReady:false
},null,2)+'\n');
