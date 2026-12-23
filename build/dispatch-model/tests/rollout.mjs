// Disposable deployment slot. Cold readback is a new process with network disabled.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {loadHost,boot} from './runtime.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
if(process.argv[2]==='read'){
 const bytes=fs.readFileSync(process.argv[3]);
 const doc=JSON.parse(bytes);
 const script=doc.assets['/artifacts/edge-translator-shim.js']; const host=await loadHost(script.bodyText??Buffer.from(script.bodyBase64,'base64').toString());
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const portable=process.argv[4]==='portable';
 const run=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const inspect=(await run({action:'inspect'})).structuredContent;
 const files=Array.from(decoded.assets,([path,asset])=>[path,sha(asset.body)]).sort();
 const output={version:inspect.specVersion,kernel:sha(decoded.wasmBytes),bundle:sha(bytes),assets:files.length,inventory:sha(JSON.stringify(files))};
 if(output.version==='1.52.0'){
   if(!portable||process.argv[5]==='reproduce'){
   const result=(await run({action:'rebuild_workspace',context:{view:'bundle'}})).structuredContent;
   assert.ok(bytes.equals(Buffer.from(JSON.stringify(result.bundle))));
   if(['measure','decisions','replay','receipts','policy','compose','interface','route','statements','cuts','sealed','protocol','named-routes','rebind','form-contract','page-authoring'].includes(process.argv[6])){
     const slots=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel.functions;
     const rows=slots.filter(f=>f.derive==='projection'&&f.service.startsWith('compiler.'));
     const Build=rows.length,Links=rows.reduce((n,r)=>n+r.dependencies.length,0),Slots=rows.reduce((n,r)=>n+r.kinds.length,0);
     assert.deepEqual(result.measurements,{Build,Links,Volume:Build+Links,Larger:Math.max(Build,Links),Slots});
     assert.equal(result.releaseReady,false);
     output.measurements=result.measurements;
     const checked=(await run({},'prism_verify_standards')).structuredContent;
     assert.equal(checked.allPassed,false);
     const pending='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';
     output.refusals=checked.contradictions.map(row=>row.code);
     assert.deepEqual(output.refusals,[pending,pending,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
   }
   }
   const observations=(await run({action:'rebuild_workspace',context:{view:'testnet'}})).structuredContent;
   assert.equal(observations.transitionsPassed,true);
   output.executed=observations.total;
 }
 console.log(JSON.stringify(output));process.exit(0);
}
const {candidate}=await import('./candidate-path.mjs');
const installations=['compose','interface','route','cuts','sealed','protocol','named-routes','rebind','form-contract','page-authoring'];
const bridge=process.argv.includes('--publisher-bridge');
const target=bridge?'handoff-files':installations.find(name=>process.argv.includes('--'+name+'-seed'))??candidate;
const workspace=!!target;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prism-testnet-'));
const active=path.join(dir,'active.json'),temp=path.join(dir,'next.json');
const read=(engine='native')=>JSON.parse(execFileSync(process.execPath,['--max-old-space-size=2500','--permission','--allow-fs-read=tests',
 '--allow-fs-read=package.json','--allow-fs-read='+active,process.argv[1],'read',active,engine,workspace||process.argv.includes('--revision')?'reproduce':'inspect',target??'baseline'],
 {env:{},stdio:['ignore','pipe','pipe'],maxBuffer:1<<20}));
const write=(data,expected,hash)=>{
 assert.equal(sha(fs.readFileSync(active)),expected,'Stale activation');
 assert.equal(sha(data),hash,'Modified activation');
 fs.writeFileSync(temp,data,{flag:'wx'});fs.renameSync(temp,active);
};
try {
 const original=fs.readFileSync('work/bundle_v151.json');
 assert.equal(sha(original),'bac2b436fd54326036699b7882cf05045974307da0404356670b6fb0ad5b549e');
 const stable=JSON.parse(original);
 const list=fs.readFileSync('../../SHA256SUMS');
 assert.equal(sha(list),'bb46b6c077dd015920bd7d05d835742d6b73e3d0ef8dcf8dfd045d821d067a9d');
 const pins=new Map(list.toString().trim().split('\n').map(row=>row.split(/\s+/).reverse()));
 for(const [key,meta] of Object.entries(stable.chunkManifest)){
   const file=key==='/artifacts/uor_admission_v2.rs'?'./work/uor_admission_v2.v1510.rs':'./work/live_'+key.slice(1).replaceAll('/','__');
   const data=fs.readFileSync(file);
   assert.equal(sha(data),pins.get(file),file);
   stable.assets[key]={contentType:meta.contentType,bodyBase64:data.toString('base64')};
 }
 stable.chunkManifest={};
 const old=Buffer.from(JSON.stringify(stable));
 fs.writeFileSync(active,old);
 const before=read(),portable={before:read('portable')};
 assert.deepEqual(before,portable.before);
 assert.equal(before.version,'1.51.0');
 const revision=process.argv.includes('--revision');
 const next=fs.readFileSync(installations.includes(target)?'build/'+target+'-seed.json':workspace?'build/'+target+'-child.json':revision?'build/revision.json':'build/bundle.json');
 const seed=JSON.parse(fs.readFileSync('verifier/policy.json')).seedSha256;
 let pin=seed;
 if(bridge){
   pin='197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd';
   assert.equal(before.bundle,'4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01');
   // Reopen from a fresh process after a torn staging write. Only the
   // committed file may determine which version boots.
   fs.writeFileSync(temp,next.subarray(0,Math.floor(next.length/2)),{flag:'wx'});
   assert.deepEqual(read(),before);
   assert.equal(sha(fs.readFileSync(active)),before.bundle);
   fs.unlinkSync(temp);
 }else if(['page-authoring','form-contract','rebind'].includes(target)){
   const {installation}=await import('./'+target+'-inputs.mjs');
   const check=JSON.parse(fs.readFileSync('build/'+target+'-assembly.json')).installation;
   assert.deepEqual([sha(next),check.bundle,check.kernel,check.assets],[installation,installation,JSON.parse(next).manifest.sha256,42]);
   pin=installation;
 }else if(target==='named-routes'){
   const {bootstrap}=await import('./named-routes-inputs.mjs');
   assert.equal(sha(next),bootstrap);
   const assembly=JSON.parse(fs.readFileSync('build/named-routes-assembly.json'));
   assert.deepEqual([assembly.bundle,assembly.kernel,assembly.assets,assembly.byteIdentical],
     [bootstrap,JSON.parse(next).manifest.sha256,42,true]);
   pin=bootstrap;
 }else if(installations.includes(target)){
   const {inspectComposition}=await import('../verifier/check.mjs');
   const {composeSeed}=await import('../verifier/compose.mjs');
   const approved=target==='protocol'?(await import('../verifier/protocol.mjs')).protocolSeed:target==='sealed'?(await import('../verifier/sealed.mjs')).sealedSeed:target==='cuts'?(await import('../verifier/browser-release.mjs')).cutSeed:target==='route'?(await import('../verifier/routes.mjs')).routeSeed:target==='interface'?(await import('../verifier/interfaces.mjs')).interfaceSeed:composeSeed;
   assert.equal(sha(next),approved);
   const report=inspectComposition(fs.readFileSync('build/factor-seed.json','utf8'),next.toString(),next.toString(),{base:approved,edits:[]},['protocol','sealed','cuts','route'].includes(target)?target:target==='interface');
   assert.equal(report.releaseReady,false);
   pin=report.bundleSha256;
 }else if(target==='policy'){
   const {checkManifest}=await import('../verifier/check.mjs');
   const {edits}=await import('./policy-inputs.mjs');
   const review=checkManifest(fs.readFileSync('build/factor-seed.json','utf8'),fs.readFileSync('build/policy-seed.json','utf8'),next.toString(),edits,'policy');
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(target==='receipts'){
   const {reviewReceiptBuild}=await import('../verifier/check.mjs');
   const {edits}=await import('./receipts-inputs.mjs');
   const {raw,report}=reviewReceiptBuild(fs.readFileSync('build/factor-seed.json','utf8'),fs.readFileSync('build/receipts-seed.json','utf8'),edits);
   assert.equal(report.releaseReady,false);
   assert.ok(next.equals(Buffer.from(raw)));
   pin=report.bundleSha256;
 }else if(target==='replay'){
   const {checkReplay}=await import('../verifier/check.mjs');
   const {edits}=await import('./replay-inputs.mjs');
   const review=checkReplay(fs.readFileSync('build/factor-seed.json'),fs.readFileSync('build/replay-seed.json'),next.toString(),edits);
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(target==='decisions'){
   const {checkDecisions}=await import('../verifier/check.mjs');
   const {edits}=await import('./decisions-inputs.mjs');
   const review=checkDecisions(fs.readFileSync('build/factor-seed.json'),fs.readFileSync('build/decisions-seed.json'),next.toString(),edits);
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(target==='measure'){
   const {checkMeasures}=await import('../verifier/check.mjs');
   const {edits}=await import('./measure-inputs.mjs');
   const review=checkMeasures(fs.readFileSync('build/factor-seed.json'),fs.readFileSync('build/measure-seed.json'),next.toString(),edits);
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(target==='columns'){
   const {checkColumnContracts}=await import('../verifier/check.mjs');
   const {edits}=await import('./factor-inputs.mjs');
   const review=checkColumnContracts(fs.readFileSync('build/factor-seed.json','utf8'),next.toString(),edits);
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(target==='factor'){
   const {checkFactorChild}=await import('../verifier/check.mjs');
   const {edits}=await import('./factor-inputs.mjs');
   const review=checkFactorChild(fs.readFileSync('build/factor-seed.json','utf8'),next.toString(),edits);
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(target==='evaluator'){
   const {checkEvaluator}=await import('../verifier/check.mjs');
   const review=checkEvaluator(fs.readFileSync('build/core-child.json','utf8'),next.toString());
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(target==='core'){
   const {checkCore}=await import('../verifier/check.mjs');
   const review=checkCore(fs.readFileSync('build/components-child.json','utf8'),next.toString());
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(target==='components'){
   const {checkComponents}=await import('../verifier/check.mjs');
   const review=checkComponents(fs.readFileSync('build/values-child.json','utf8'),next.toString());
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(target==='linked'){
   const {checkLinked}=await import('../verifier/check.mjs');
   const review=checkLinked(fs.readFileSync('build/plan-child.json','utf8'),next.toString());
   assert.equal(review.releaseReady,false);
   pin=review.bundleSha256;
 }else if(workspace){
   const {checkWorkspace}=await import('../verifier/check.mjs');
   const {edits}=await import('./'+target+'-inputs.mjs');
   const reviewed=checkWorkspace(fs.readFileSync('build/'+target+'-seed.json','utf8'),next.toString(),edits.map(e=>e.value));
   assert.equal(reviewed.releaseReady,false);
   pin=reviewed.bundleSha256;
 }else if(revision){
   const {checkProjection}=await import('../verifier/check.mjs');
   const reviewed=checkProjection(fs.readFileSync('build/bundle.json','utf8'),next.toString(),
    {contract:'expression.dispatch.v1',columns:['boolean','integer','text','array','object']});
   pin=reviewed.bundleSha256;
 }
 assert.throws(()=>write(next,'stale',pin),/Stale activation/);
 assert.throws(()=>write(next.subarray(1),before.bundle,pin),/Modified activation/);
 assert.equal(sha(fs.readFileSync(active)),before.bundle);
 write(next,before.bundle,pin);
 const during=read();assert.equal(during.version,'1.52.0');assert.equal(during.bundle,pin);
 assert.equal(during.executed,81);
 portable.during=read('portable');
 assert.deepEqual(portable.during,during);
 assert.throws(()=>write(old,before.bundle,before.bundle),/Stale activation/);
 assert.throws(()=>write(old.subarray(1),during.bundle,before.bundle),/Modified activation/);
 assert.equal(sha(fs.readFileSync(active)),during.bundle);
 if(bridge){
   fs.writeFileSync(temp,old.subarray(0,Math.floor(old.length/2)),{flag:'wx'});
   assert.equal(sha(fs.readFileSync(active)),during.bundle);
   fs.unlinkSync(temp);
 }
 write(old,during.bundle,before.bundle);
 const after=read();assert.deepEqual(after,before);
 portable.after=read('portable');assert.deepEqual(portable.after,before);
 fs.writeFileSync(workspace?'build/'+target+'-rollout.json':revision?'build/revision-rollout.json':'build/rollout-report.json',JSON.stringify({scope:'temporary offline slot, materialized v1.51 assets, no publisher writes',before,during,after,portable},null,2));
 console.log('Both cold engines verified activation and rollback. Stale and corrupt writes rejected in both directions.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
