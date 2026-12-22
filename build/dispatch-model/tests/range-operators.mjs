import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {checkRangeOperators} from '../verifier/range-operators.mjs';
import {installation,kernel} from './range-operators-inputs.mjs';
const read=name=>readFileSync('build/'+name+'-seed.json');
const raw=read('range-operators'),parent=read('operator-authoring'),factor=read('factor');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const subject=b=>({bundle:sha(JSON.stringify(b)),kernel:b.manifest.sha256});
const asset=(b,name)=>JSON.parse(b.assets['/artifacts/'+name+'.json'].bodyText);
const base=JSON.parse(raw),before=asset(JSON.parse(parent),'prism-workspace-source');
assert.equal(sha(raw),installation);
const receipt=verifyFormDistribution(raw,factor,[],{bundle:installation,kernel},parent);
const damaged=asset(base,'prism-workspace-source');
const names=damaged.runtime.services['compiler.rangePlan'].output.value.$branch[1].$let[0][1].$get[0].$data.names;
[names[0],names[1]]=[names[1],names[0]];
assert.throws(()=>checkRangeOperators(before,damaged),/different compiler range planner/);
console.log('Installation and expanded planner matched.');
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const publicKeyRaw=publicKey.export({format:'jwk'}).x,sub='uor://afflom';
const msg='uor1.'+Buffer.from(JSON.stringify({sub,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
const directory=fixtureDirectory({subject:sub,role:'maintainer',publicKey:{raw:publicKeyRaw}});
const draftKey=randomBytes(32).toString('base64url');
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function session(b,portable=false){
 const decoded=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable,directory);
 const expectedSource=b.manifest.sourceBlake3;
 return {
  compile:context=>call({action:'rebuild_workspace',context:{view:'bundle',expectedSource,...context}}),
  draft:args=>call({expectedSource,draftKey,...args},'prism_workspace_draft','tools/call',{authorization})
 };
}
const success=reply=>{assert.ok(!reply.isError,reply.structuredContent.code);return reply.structuredContent};
const form=(control,text,selected=[],state='')=>({op:'submitForm',control,value:{text,selected,path:[],state}});
const firstForms=[form('defineOperator/add','CountWith'),form('interface/preview_revision','EditReview',['draft.edits'])];
const scope='custom.EditReview';
const secondForms=[form('derive/CountWith/'+scope,'ReviewCost',['draft.edits'],'number.one'),
 form('require/minimum/'+scope,'WithinBudget',['number.eight'],'ReviewCost')];
const firstIntent=[{op:'defineOperator',control:'add',value:'CountWith'},{op:'defineInterface',control:'EditReview',
 value:{destination:'preview_revision',fields:['draft.edits']}}];
const calc=(name,operator,inputs,mode)=>({op:'defineProjection',control:'compose',value:{name,operator,inputs,mode,scope}});
const secondIntent=[calc('ReviewCost','CountWith',['draft.edits','number.one'],'derive'),
 calc('WithinBudget','minimum',['number.eight','ReviewCost'],'require')];
async function enterForms(client,forms,view){
 let prior={};
 for(const [n,change] of forms.entries()){
  const result=success(await client.compile({...prior,view:n===forms.length-1?view:'edit',edits:[change]}));
  if(n===forms.length-1)return result;
  prior={checkpoint:result.checkpoint,checkpointBlake3:result.checkpointBlake3};
 }
}
const root=await session(base);
const draft=await enterForms(root,firstForms,'edit');
assert.deepEqual(draft.checkpoint.operations,firstIntent);
const saved=success(await root.draft({action:'save_revision',edits:draft.checkpoint.operations,expectedCheckpoint:draft.checkpointBlake3}));
assert.ok(saved.sealed&&saved.reference);
const fresh=await session(base);
const opened=success(await fresh.draft({action:'open_revision',reference:saved.reference}));
assert.deepEqual(opened.checkpoint.operations,firstIntent);
const first=success(await fresh.compile({checkpoint:opened.checkpoint,checkpointBlake3:opened.checkpointBlake3}));
assert.equal(first.releaseReady,false);
const review=(bundle,edits)=>({...verifyFormDistribution(raw,factor,edits,subject(bundle)),bytes:Buffer.byteLength(JSON.stringify(bundle))});
const initial=review(first.bundle,firstIntent);
console.log('Recovered interface matched.');
const child=await session(first.bundle);
const second=await enterForms(child,secondForms,'bundle');
assert.deepEqual(second.checkpoint.operations,secondIntent);
const final=review(second.bundle,[...firstIntent,...secondIntent]);
assert.ok(final.bytes<8388608);
assert.ok(final.bytes-raw.length>8388608-parent.length,'revision growth must exercise the recovered capacity');
const cold=await session(second.bundle);
assert.deepEqual(subject(success(await cold.compile({})).bundle),subject(second.bundle));
console.log('Independent child and cold rebuild matched.');
const observations=[];
const writes=capturedPosts.length;
for(const [engine,client] of [['native',cold],['portable',await session(second.bundle,true)]]){
 for(const count of [7,8]){
  const edits=Array.from({length:count},(_,n)=>({op:'setTitle',value:'Review '+(n+1)}));
  const reply=await client.draft({action:'preview_revision',edits});
  assert.equal(!!reply.isError,count===8,reply.structuredContent.code);
  if(count===7)assert.deepEqual(reply.structuredContent.checkpoint.operations,edits);
  else assert.equal(reply.structuredContent.code,'PRIVATE_PREVIEW_RULE_FAILED');
  observations.push({engine,count,accepted:!reply.isError});
 }
}
assert.equal(capturedPosts.length,writes);
writeFileSync('build/range-operators-review.json',JSON.stringify({installation:receipt,bytes:raw.length,savedBytes:parent.length-raw.length,
 remainingBytes:8388608-raw.length,initial,final,privateCheckpointRecovered:true,cold:true,observations,releaseReady:false},null,2)+'\n');
