import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {installation,kernel} from './machine-authoring-inputs.mjs';
const read=id=>readFileSync('build/'+id+'-seed.json');
const raw=read('machine-authoring'),seed=JSON.parse(raw),factor=read('factor');
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
const subject=b=>({bundle:createHash('sha256').update(JSON.stringify(b)).digest('hex'),kernel:b.manifest.sha256});
async function session(bundle,portable=false){
 const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const invoke=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 return ctx=>invoke({action:'rebuild_workspace',context:{expectedSource:bundle.manifest.sourceBlake3,...ctx}});
}
const ok=r=>{assert.ok(!r.isError,r.structuredContent.code);return r.structuredContent};
const prism='prism-testnet',edit=(from,event,value)=>({op:'defineTransition',prism,from,event,value});
const first=edit('Idle','retire','Retired'),second=edit('Retired','replace','Idle');
const form=({prism,from,event,value})=>({op:'submitForm',control:'defineTransition',
 value:{text:[prism,from,event,value].join('/'),selected:[],path:[],state:''}});
const parent=await session(seed);
for(const bad of [{...first,prism:'missing'},edit('Missing','retire','Retired'),edit('Idle','summon','Other'),
 edit('Idle','constructor','Other'),edit('Idle','retire','<invalid>'),{...first,value:3},{...first,control:'extra'}]){
 assert.ok((await parent({view:'edit',edits:[bad]})).isError,JSON.stringify(bad));
}
const evidence=[];
let child=seed;
for(const [index,operation] of [first,second].entries()){
 const machine=await session(child);
 const result=ok(await machine({view:'bundle',edits:[index===0?form(operation):operation]}));
 assert.deepEqual(result.checkpoint.operations,[operation]);
 assert.equal(result.releaseReady,false);
 const bundle=result.bundle;
 assert.ok(Buffer.byteLength(JSON.stringify(bundle))<8388608);
 for(const portable of [false,true]){
   const check=await session(bundle,portable);
   for(const change of [first,second].slice(0,index+1)){
     const reply=ok(await check({view:'run',prism,state:change.from,event:change.event}));
     assert.equal(reply.nextState,change.value);
   }
   assert.ok((await check({view:'edit',edits:[operation]})).isError);
 }
 const ops=[first,second].slice(0,index+1);
 console.log('Executed revision',index+1,subject(bundle));
 evidence.push(verifyFormDistribution(raw,factor,ops,subject(bundle)));
 child=bundle;
}
const final=child;
assert.deepEqual(subject(ok(await (await session(final))({view:'bundle'})).bundle),subject(final));
const installationReceipt=verifyFormDistribution(raw,factor,[],{bundle:installation,kernel},read('testnet-workflow'));
writeFileSync('build/machine-authoring-review.json',JSON.stringify({installationReceipt,revisions:evidence,
 engines:['native','portable'],coldRebuild:true,releaseReady:false},null,2)+'\n');
