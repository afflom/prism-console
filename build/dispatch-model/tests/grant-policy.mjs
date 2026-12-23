import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {grantPolicyImage,sharedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';

function read(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 return JSON.parse(raw);
}
const parent=read('shared-enrollment',sharedEnrollmentImage),child=read('grant-policy',grantPolicyImage);
const source=JSON.parse(child.assets[sourcePath].bodyText);
const edge='/artifacts/edge-translator-shim.js';
assert.deepEqual(child.assets['/manager-app.js'],parent.assets['/manager-app.js']);
const changes=[
 p=>p.sweep++,
 p=>p.maxBody++,
 p=>p.session.actions.read='rotate',
 p=>p.session.storage.session='other:',
 p=>p.session.errors.token[1]=200,
 p=>p.session.binding='unbound',
 p=>p.session.format.segments--
];
const compiler=process.argv[2]==='--compiler';
assert.equal(process.argv.length,compiler?3:2);
if(compiler){
 const host=await loadHost(child.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
 for(const change of changes){
  const copy=structuredClone(source);
  change(copy.runtime.issuer.grants);
  const inputs=new Map(assets);
  inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(copy))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(result.isError,true);
   assert.equal(result.structuredContent.code,'INVALID_ISSUER_POLICY');
  }
  console.log('Both engines rejected',change.toString());
 }
 process.exit(0);
}
const load=async bundle=>loadHost(bundle.assets[edge].bodyText+'\nexport {ISSUER,transactGrant};');
async function exercise(bundle){
 const {ISSUER,transactGrant}=await load(bundle);
 let rows=new Map(),fault,operations=[];
 const binding={issuerBinding:{publisher:ISSUER.publisher,storage:{async transaction(run){
  const draft=new Map(rows);
  const result=await run({
   get:key=>draft.get(key),
   delete:key=>{operations.push(['delete',key]);draft.delete(key)},
   put:(key,value)=>{operations.push(['put',key,value]);draft.set(key,value)},
   list:({prefix,end,limit})=>{
    if(fault)throw Error('storage unavailable');
    assert.equal(prefix,'oauth-expiry:');
    assert.equal(limit,32);
    assert.match(end,/^oauth-expiry:[0-9]{12}$/);
    return [...draft].filter(([k])=>k.startsWith(prefix)&&k<end).sort().slice(0,limit);
   }
  });
  rows=draft;
  return result;
 }}}};
 const run=(use,decide)=>transactGrant(binding,decide,'fixture',{use});
 const first={active:true,ends:4000000000,revision:1},second={...first,revision:2};
 for(let i=0;i<40;i++){
  rows.set('oauth-expiry:'+String(i).padStart(12,'0')+':old'+i,'old'+i);
  rows.set('old'+i,'expired');
 }
 await run('code',(_,p)=>{assert.equal(p,null);return first});
 assert.equal(rows.size,18);
 assert.equal([...rows.keys()].filter(k=>k.startsWith('oauth-session:')).length,1);
 const saved=[...rows],writes=operations.length;
 assert.deepEqual(await run('present',(_,p)=>p),first);
 assert.equal(await run('rotate',()=>null),null);
 assert.equal(operations.length,writes);
 fault=true;
 await assert.rejects(run('rotate',()=>second),/storage unavailable/);
 assert.deepEqual([...rows],saved);
 fault=false;
 const rotate=()=>run('rotate',(_,p)=>p.revision===1?second:null);
 assert.deepEqual(await rotate(),second);
 assert.equal(await rotate(),null);
 assert.equal(rows.size,2);
 assert.deepEqual(await run('present',(_,p)=>p),second);
 await assert.rejects(transactGrant({},()=>null,'fixture',{}),/Missing publisher storage/);
 return {operations,rows:[...rows]};
}
assert.deepEqual(await exercise(child),await exercise(parent));
console.log('Matching create, read, refusal, rollback, rotation, replay and 32-row cleanup');
function inventory(bundle){
 const {callbacks,decisions}=runtimeReview(bundle);
 const reviewed=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 return {reviewed,open:decisions.counts.modelTargetCallbacks};
}
const current=inventory(child);
assert.deepEqual(current,inventory(parent));
console.log(current.reviewed.length,'reviews retained,',current.open,'open');
