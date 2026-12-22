// Rebuild the guest compiler twice through private workspace revisions.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {reviewWorkspaceObservation} from '../verifier/workspace-observation.mjs';
import {replayAppTransitions} from '../verifier/app-transitions.mjs';

const raw=readFileSync('build/input-requirements-seed.json'),base=JSON.parse(raw),factor=readFileSync('build/factor-seed.json');
const stages=['app-compiler-transition-table','app-compiler-determinism'];
const model=id=>JSON.parse(readFileSync('models/'+id+'.json'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const subject='uor://afflom',{publicKey,privateKey}=generateKeyPairSync('ed25519'),publicKeyRaw=publicKey.export({format:'jwk'}).x;
const directory=fixtureDirectory({subject,role:'maintainer',publicKey:{raw:publicKeyRaw}}),draftKey=randomBytes(32).toString('base64url');
const ok=result=>{assert.ok(!result.isError,result.structuredContent?.code);return result.structuredContent};
async function session(bundle,portable=false){
 const d=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,d.wasmBytes,d.assets,portable,directory),expectedSource=bundle.manifest.sourceBlake3;
 const claim='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),privateKey).toString('base64url');
 return {call,workspace:async(view,context={})=>ok(await call({action:'rebuild_workspace',context:{view,expectedSource,...context}})),
   draft:async args=>ok(await call({expectedSource,draftKey,...args},'prism_workspace_draft','tools/call',{authorization}))};
}
async function generate(parent,edits){
 const writer=await session(parent),change=await writer.workspace('edit',{edits});
 const saved=await writer.draft({action:'save_revision',edits,expectedCheckpoint:change.checkpointBlake3});
 assert.equal(saved.sealed,true);
 const fresh=await session(parent),opened=await fresh.draft({action:'open_revision',reference:saved.reference});
 assert.deepEqual(opened.checkpoint.operations,edits);assert.equal(opened.checkpointBlake3,change.checkpointBlake3);
 const built=await fresh.workspace('bundle',{checkpoint:opened.checkpoint,checkpointBlake3:opened.checkpointBlake3});
 assert.equal(built.releaseReady,false);return built.bundle;
}
const models=JSON.parse(base.assets['/artifacts/console-ui-model.json'].bodyText).builtInPrisms;
const custom=structuredClone(models.find(m=>m.prism==='prism-testnet'));
const {transitions}=custom.facets.uml;
const first=transitions[0],other=custom.facets.uml.states.find(s=>s!==first.to&&s!==first.from);
assert.ok(other);
const conflicting=structuredClone(custom);conflicting.facets.uml.transitions.push({...first,to:other});
const reversed=structuredClone(conflicting);reversed.facets.uml.transitions.reverse();
const valid=structuredClone(custom);valid.facets.uml.transitions.push({...first,event:'distinct_event',to:other});
const check=async(call,prismModel)=>(await call({action:'compile_wasm',prismModel})).structuredContent;
const parent=await session(base),guests=[];
for(const m of [...models,valid]){
 const compiled=await check(parent.call,m);assert.equal(compiled.compiled,true);
 guests.push(compiled.wasmBase64);
}
const revisions=[],operations=[];
let current=base;
for(const stage of stages){
 const edits=model(stage);operations.push(...edits);
 const inherited=await (await session(current)).workspace('model');
 const unauthorized=structuredClone(edits[0]);unauthorized.value.$branch[0]=true;
 const lib=JSON.parse(current.assets['/artifacts/prism-runtime-library.json'].bodyText);
 assert.throws(()=>replayAppTransitions(inherited,lib,unauthorized));
 current=await generate(current,edits);
 const packed=JSON.stringify(current),review=reviewWorkspaceObservation(raw,factor,operations,packed);
 const engines=[];
 for(const portable of [false,true]){
   const {call}=await session(current,portable);
   for(const [i,m] of [...models,valid].entries()){
     const r=await check(call,m);assert.equal(r.compiled,true);
     assert.ok(r.wasmBase64===guests[i],'Guest bytes changed for '+m.prism);
   }
   const conflicted=[];
   for(const m of [conflicting,reversed]){
     const compiler=await check(call,m);
     const graph=await call({query:'query($input:JSON!){compilePrismWasm(input:$input)}',variables:{input:{prismModel:m}}},'execute_graphql');
     const result=graph.structuredContent;
     const graphql=compiler.compiled?result.data.compilePrismWasm:result.errors[0].extensions;
     assert.equal(graphql.compiled,compiler.compiled);
     if(stage===stages[0]){
       assert.equal(compiler.compiled,true);
       const guest=new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(compiler.wasmBase64,'base64')));
       const chosen=guest.exports.uml_step(compiler.umlStateIndex[first.from],compiler.umlEventIndex[first.event]);
       conflicted.push(custom.facets.uml.states[chosen]);
     }else{
       const execution=await call({prismModel:m,state:0,event:0},'prism_run_app');
       assert.equal(execution.isError,true);
       for(const r of [compiler,graphql,execution.structuredContent]){
         assert.equal(r.status,422);assert.equal(r.compiled,false);assert.equal(r.wasmBase64,undefined);
         assert.deepEqual(r.contradictions.map(x=>x.code),['UML_AMBIGUOUS_TRANSITION']);
       }
       conflicted.push(compiler.contradictions[0].code);
     }
   }
   if(stage===stages[0])assert.notEqual(conflicted[0],conflicted[1]);
   engines.push({engine:portable?'portable':'native',identicalGuestModules:guests.length,conflicting:conflicted});
 }
 console.log(stage,review.reviewedChild);
 revisions.push({stage,bundle:review.reviewedChild,kernel:review.kernel,bytes:Buffer.byteLength(packed),
   functions:review.assembly.functions,assets:review.assembly.assets,privateCheckpointRecovered:true,engines});
}
const final=JSON.stringify(current);
assert.ok(JSON.stringify((await (await session(current)).workspace('bundle')).bundle)===final,'Cold rebuild changed the compiler distribution');
writeFileSync('build/app-compiler-child.json',final,{mode:0o600});
writeFileSync('build/app-compiler-transitions-review.json',JSON.stringify({parent:sha(raw),revisions,coldRebuild:true,releaseReady:false},null,2)+'\n');
