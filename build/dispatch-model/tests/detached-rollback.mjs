// Exercise the pinned archive route while the disposable ledger still has
// an active detached head. Never remove or edit a signed record to recover.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createIsolatedSlotManager,reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {openCutover} from '../publisher/cutover.mjs';
import {parentSnapshot,openParentSnapshot} from '../verifier/stable-command.mjs';
import {selectServingBytes} from '../verifier/serving-gate.mjs';
import {verifyRecovery} from '../verifier/stable-release.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const parentPin='4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01';
const revision='daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f';

export function retainParent(directory,workspace){
 const rollback=reconstructParent151();
 assert.equal(sha(rollback),parentPin);
 const kernelSha256=JSON.parse(rollback).manifest.sha256;
 const {bytes:snapshotBytes,sha256:pin}=parentSnapshot(
   {version:workspace.version,revision:workspace.revision,bundleSha256:parentPin,kernelSha256,directory},rollback);
 return {snapshotBytes,rollback,pin};
}

async function checkServing(directory,route,activePath,raw){
 const origin='https://bridge.test';
 let changed=false;
 const snapshot=()=>({policy:{route,directory},archive:changed?raw:readFileSync(activePath)});
 const open=()=>openCutover({origin,snapshot,selectServingBytes});
 const expected=JSON.parse(readFileSync(activePath));
 const bytes=a=>Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8');
 const index=bytes(expected.assets['/index.html']);
 const manifest=JSON.parse(bytes(expected.assets['/mcp-manifest.json']));
 const tools=manifest.tools.filter(t=>t.minRoleRank<=0).map(t=>t.name);
 for(const worker of [open(),open()]){
   for(const stale of [false,true,false]){
     changed=stale;
     const get=await worker.fetch(new Request(origin+'/'));
     const post=await worker.fetch(new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}));
     for(const reply of [get,post]){
       assert.equal(reply.status,stale?503:200);
       assert.equal(reply.headers.get('x-prism-installation'),stale?null:parentPin);
     }
     if(!stale){
       assert.ok(Buffer.from(await get.arrayBuffer()).equals(index));
       assert.deepEqual((await post.json()).result.tools.map(t=>t.name),tools);
     }
   }
 }
 return tools.length;
}

export async function testRollback(h,retained,raw,start,end){
 const {live,rollback:parent}=openParentSnapshot(retained,retained.pin);
 assert.deepEqual(live.directory,h.directory);
 assert.equal(live.revision,start.workspace.revision);
 assert.match(live.revision,/^[0-9a-f]{64}$/);
 assert.throws(()=>openParentSnapshot({...retained,rollback:raw},retained.pin),/Rollback digest differs/);
 const route={mode:'archive',archiveSha256:live.bundleSha256};
 const select=bytes=>selectServingBytes({route},bytes);
 const current=await h.serving('before isolated recovery');
 const doc=JSON.parse(raw);
 assert.equal(current.source,'resolved');
 assert.equal(current.kernelSha256,doc.manifest.sha256);
 assert.deepEqual(current.assets,Object.fromEntries(Object.entries(doc.assets).map(([path,a])=>
   [path,sha(a.bodyText??Buffer.from(a.bodyBase64,'base64'))])));
 assert.equal(start.workspace.version,'1.51.0');
 assert.equal(end.workspace.version,'1.52.0');
 const slotDir=mkdtempSync(join(tmpdir(),'prism-detached-recovery-'));
 try{
   const paths={slotDir,auditLogPath:join(slotDir,'history')};
   const slot=createIsolatedSlotManager(paths);
   const {closure}=slot.initialize(select(parent),'1.51.0');
   const activation={bundleBytes:raw,expectedActiveSha256:parentPin,expectedBundleSha256:sha(raw),
     expectedKernelSha256:current.kernelSha256,expectedParentRevision:revision,expectedAssetCount:42,
     slotName:'detached',version:'1.52.0'};
   slot.simulateInterruptedWrite({...activation,label:'interrupt'});
   slot.stageAndActivate(activation);
   assert.ok(readFileSync(slot.activePath).equals(raw));
   const rollback={targetBundleBytes:select(parent),expectedActiveSha256:sha(raw),expectedTargetSha256:parentPin,
     expectedTargetKernelSha256:closure.kernelSha256,slotName:'detached',version:'1.51.0'};
   assert.throws(()=>select(raw),/Unavailable recovery installation/);
   assert.throws(()=>select(Buffer.concat([parent,Buffer.from(' ')])),/Unavailable recovery installation/);
   assert.throws(()=>slot.rollback({...rollback,expectedActiveSha256:parentPin}),/Stale rollback head/);
   assert.ok(readFileSync(slot.activePath).equals(raw));
   slot.rollback(rollback);
   assert.throws(()=>slot.rollback(rollback),/Stale rollback head/);
   const cold=createIsolatedSlotManager(paths);
   assert.ok(select(readFileSync(cold.activePath)).equals(parent));
   const anonymousTools=await checkServing(live.directory,route,cold.activePath,raw);
   const history=cold.readAuditLog();
   // The disposable receiver has its own workspace. Never use the
   // materialized image's intended parent to attest a different ledger.
   const sameParent=live.revision===revision;
   if(!sameParent)assert.throws(()=>verifyRecovery(raw,parent,live,history),/STALE_PARENT_REVISION/);
   verifyRecovery(raw,parent,{...live,revision},history);
   history[1].status='committed';
   assert.throws(()=>verifyRecovery(raw,parent,live,history),/Tampered/);
   // A cold resolver which ignores the archive route still selects the
   // newer signed head. The isolated rollback cannot undo that promotion.
   assert.deepEqual(await h.queue(),end);
   assert.deepEqual(await h.serving('after isolated recovery'),current);
   return {anonymousTools,fixtureRevision:live.revision,reviewedParent:revision,sameParent,restoredSlotSha256:parentPin,ledgerVersion:end.workspace.version,
     resolvedKernelSha256:current.kernelSha256,queueUnchanged:true,publisherRollback:false};
 }finally{rmSync(slotDir,{recursive:true,force:true})}
}
