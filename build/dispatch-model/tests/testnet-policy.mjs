import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {reviewWorkspaceObservation} from '../verifier/workspace-observation.mjs';
import {gate,rule} from './testnet-policy-inputs.mjs';
const compact=process.argv.includes('--driver-instructions');
const workflow=compact||process.argv.includes('--testnet-workflow');
const profile=compact?'driver-instructions':workflow?'testnet-workflow':'testnet-policy';
const {installation,kernel}=await import('./'+profile+'-inputs.mjs');
const read=name=>readFileSync('build/'+name+'-seed.json');
const raw=read(profile),base=JSON.parse(raw),factor=read('factor');
const sha=value=>createHash('sha256').update(value).digest('hex');
const subject=b=>({bundle:sha(JSON.stringify(b)),kernel:b.manifest.sha256});
const review=verifyFormDistribution(raw,factor,[],{bundle:installation,kernel},read(compact?'proposal-review':workflow?'testnet-policy':'testnet-selection'));
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const publicKeyRaw=publicKey.export({format:'jwk'}).x,sub='uor://afflom';
const claim='uor1.'+Buffer.from(JSON.stringify({sub,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),privateKey).toString('base64url');
const directory=fixtureDirectory({subject:sub,role:'maintainer',publicKey:{raw:publicKeyRaw}}),draftKey=randomBytes(32).toString('base64url');
const ok=r=>{assert.ok(!r.isError,r.structuredContent.code);return r.structuredContent};
async function session(bundle,portable=false){
 const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable,directory),expectedSource=bundle.manifest.sourceBlake3;
 return {compile:ctx=>call({action:'rebuild_workspace',context:{expectedSource,view:'bundle',...ctx}}),
   draft:args=>call({...args,draftKey,expectedSource},'prism_workspace_draft','tools/call',{authorization})};
}
const form=(control,text,selected,state='')=>({op:'submitForm',control,value:{text,selected,path:[],state}});
const root=await session(base);
const draft=ok(await root.compile({view:'edit',edits:[form('interface/testnet-run-selection',gate.control,gate.value.fields)]}));
assert.deepEqual(draft.checkpoint.operations,[gate]);
const saved=ok(await root.draft({action:'save_revision',edits:[gate],expectedCheckpoint:draft.checkpointBlake3}));
const fresh=await session(base);
const checkpoint=ok(await fresh.draft({action:'open_revision',reference:saved.reference}));
const first=ok(await fresh.compile({checkpoint:checkpoint.checkpoint,checkpointBlake3:checkpoint.checkpointBlake3}));
const initial=verifyFormDistribution(raw,factor,[gate],subject(first.bundle));
console.log('Independently reconstructed the privately restored Testnet interface.');
const editor=await session(first.bundle);
const negative=await editor.compile({view:'edit',edits:[{...rule,value:{...rule.value,inputs:['number.zero','testnet.rejections']}}]});
assert.ok(negative.isError);
const second=ok(await editor.compile({edits:[form('require/minimum/custom.RollbackReview',rule.value.name,['number.zero'],'testnet.versions')]}));
assert.deepEqual(second.checkpoint.operations,[rule]);
const child=JSON.stringify(second.bundle);
const final=reviewWorkspaceObservation(raw,factor,[gate,rule],child).assembly;
if(compact)assert.throws(()=>reviewWorkspaceObservation(raw,factor,[gate],child),
 undefined,'An incomplete edit history must fail independent assembly');
assert.ok(Buffer.byteLength(JSON.stringify(second.bundle))<=8388608);
const native=await session(second.bundle),portable=await session(second.bundle,true);
assert.deepEqual(subject(ok(await native.compile({})).bundle),subject(second.bundle));
console.log('Independently reconstructed the authored selection rule and cold child.');
const list={action:'list',kind:'testnet-run-selection',draftId:'alpha'};
async function record(expectedRevision,event,assignment={}){
 return ok(await native.draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
   draftId:'alpha',expectedRevision,operations:[{event,...assignment}]})).rekorUuid;
}
const pointer=id=>({instance:'blake3:'+sha(id),reference:'edit-'+sha('checkpoint '+id)+'@'+sha('stored '+id)});
const initialSelection=pointer('original'),next=pointer('upgraded');
const provision=await record('new','provision',initialSelection);
const start=await record(provision,'start');
async function observe(client,head,expected){
 const before=capturedPosts.length;
 const reply=await client.draft({...list,expectedRevision:head,draftState:{owner:sub,head}});
 if(typeof expected==='string')assert.equal(reply.structuredContent.code,expected);
 else assert.deepEqual(ok(reply),{type:'prism.testnet.run-selection.v1',owner:sub,name:'alpha',head,...expected});
 assert.equal(capturedPosts.length,before);
}
for(const c of [native,portable])await observe(c,start,initialSelection);
const upgrade=await record(start,'upgrade',next);
await observe(editor,upgrade,next);
for(const c of [native,portable]){
 await observe(c,upgrade,'TESTNET_RUN_RULE_FAILED');
 if(workflow){
   const writes=capturedPosts.length;
   const refused=await c.draft({action:'run_testnet',draftId:'alpha',expectedRevision:upgrade,draftState:{owner:sub,head:upgrade}});
   assert.equal(refused.structuredContent.code,'TESTNET_RUN_RULE_FAILED');
   assert.equal(capturedPosts.length,writes);
 }
}
const back=await record(upgrade,'rollback');
for(const c of [native,portable])await observe(c,back,initialSelection);
const stop=await record(back,'stop');
for(const c of [native,portable])await observe(c,stop,'TESTNET_NOT_RUNNING');
writeFileSync('build/'+profile+(workflow?'-authoring':'-review')+'.json',JSON.stringify({installation:review,initial,final,privateCheckpointRecovered:true,
 coldRebuild:true,...(workflow?{namedRunEnforcedRule:true}:{}),...(compact?{incompleteHistoryRefused:true}:{}),outOfScopeFieldRefused:true,baselineAllowedUpgrade:true,engines:['native','portable'],
 observations:['running original selected','upgraded selection refused by authored rule','rolled back selection restored','stopped selection refused by lifecycle'],
 releaseReady:false},null,2)+'\n');
