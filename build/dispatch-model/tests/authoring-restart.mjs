// Two disposable MCP client processes, one isolated simulated publisher.
// Process two only receives a reference, a new session and the same draft key.
import {fork} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,fixtureDirectory} from './runtime.mjs';
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const sub='uor://afflom';
const instances=process.argv.includes('--testnet-instances');
const sharedForms=process.argv.includes('--form-contract');
const rebinding=process.argv.includes('--rebind');
const namedRoutes=process.argv.includes('--named-routes');
const protocol=process.argv.includes('--protocol'),sealed=protocol||process.argv.includes('--sealed'),route=sharedForms||rebinding||namedRoutes||sealed||process.argv.includes('--route'),scoped=route||process.argv.includes('--interface'),compose=scoped||process.argv.includes('--compose'),policy=process.argv.includes('--policy'),records=process.argv.includes('--records'),relations=records||process.argv.includes('--relations');
const manifest=compose||policy||relations||process.argv.includes('--manifest-rules');
const receipts=manifest||process.argv.includes('--receipts');
const decisions=process.argv.includes('--decisions');
const measure=process.argv.includes('--measure');
const factor=process.argv.includes('--factor');
const evaluator=process.argv.includes('--evaluator');
const planner=receipts||decisions||measure||factor||evaluator||process.argv.includes('--plan');
const readers=process.argv.includes('--readers');
const integrated=process.argv.includes('--integrated');
const workspace=integrated||process.argv.includes('--workspace');
const publication=planner||readers||workspace||process.argv.includes('--publication');
const {edits:sequence,bootstrap}=await import(instances?'./testnet-instances-inputs.mjs':sharedForms?'./form-contract-inputs.mjs':rebinding?'./rebind-inputs.mjs':namedRoutes?'./named-routes-inputs.mjs':protocol?'./protocol-inputs.mjs':sealed?'./sealed-inputs.mjs':route?'./route-inputs.mjs':scoped?'./interface-inputs.mjs':compose?'./compose-inputs.mjs':policy?'./policy-inputs.mjs':records?'./records-inputs.mjs':relations?'./relation-inputs.mjs':manifest?'./manifest-inputs.mjs':receipts?'./receipts-inputs.mjs':decisions?'./decisions-inputs.mjs':measure?'./measure-inputs.mjs':factor?'./factor-inputs.mjs':evaluator?'./evaluator-inputs.mjs':planner?'./plan-inputs.mjs':readers?'./read-inputs.mjs':integrated?'./integrated-inputs.mjs':workspace?'./workspace-inputs.mjs':publication?'./publication-inputs.mjs':'./sequence.mjs');
const combined=instances||publication||process.argv.includes('--combined');
const file=instances?'build/testnet-instances-seed.json':sharedForms?'build/form-contract-seed.json':rebinding?'build/rebind-authoring.json':namedRoutes?'build/named-routes-seed.json':protocol?'build/protocol-seed.json':sealed?'build/sealed-seed.json':route?'build/route-seed.json':scoped?'build/interface-seed.json':compose?'build/compose-seed.json':policy?'build/policy-seed.json':records?'build/records-seed.json':relations?'build/relation-seed.json':manifest?'build/manifest-seed.json':receipts?'build/receipts-seed.json':decisions?'build/decisions-seed.json':measure?'build/measure-seed.json':factor?'build/factor-seed.json':evaluator?'build/evaluator-child.json':planner?'build/plan-seed.json':readers?'build/read-seed.json':integrated?'build/integrated-seed.json':workspace?'build/workspace-seed.json':publication?'build/publication.json':combined?'build/combined.json':'build/bundle.json';
if(process.send){
 const [{raw,headers,reference}]=await once(process,'message');
 assert.equal(process.permission.has('fs.read','build/source.json'),false);
 assert.equal(process.permission.has('fs.read','build/child.json'),false);
 assert.equal(process.permission.has('fs.read','verifier/policy.json'),false);
 assert.equal(process.permission.has('child'),false);
 globalThis.fetch=async(url,options)=>{
   const id=crypto.randomUUID();
   const response=new Promise(resolve=>{
     const receive=m=>{if(m.id===id){process.off('message',receive);resolve(m)}};
     process.on('message',receive);
   });
   process.send({id,url:String(url),method:options.method,body:options.body});
   const {status,text}=await response;
   return new Response(text,{status,headers:{'content-type':'application/json'}});
 };
 const b=JSON.parse(fs.readFileSync(file)),expectedSource=b.manifest.sourceBlake3;
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,d.wasmBytes,d.assets,false,fixtureDirectory({subject:sub,publicKey:{raw},role:'maintainer'}));
 const rebuild=async context=>{
   const r=await call({action:'rebuild_workspace',context:{...context,expectedSource}});
   assert.ok(!r.isError,r.structuredContent.code);
   return r.structuredContent;
 };
 const draft=(args,h=headers)=>call(args,'prism_workspace_draft','tools/call',h);
 if(!reference){
   const plan=await rebuild({view:'edit',edits:route?sequence.slice(0,1):combined?sequence:[{op:'defineProjection',value:{contract:'expression.dispatch.v1',columns:['scalars','containers']}},{op:'defineProjection',value:{contract:'expression.dispatch.v1',columns:['boolean','integer','text','array','object']}}]});
   const saved=await draft({action:'save_revision',expectedSource,edits:plan.checkpoint.operations,expectedCheckpoint:plan.checkpointBlake3});
   assert.equal(saved.structuredContent.sealed,true,saved.structuredContent.code);
   process.send({done:{reference:saved.structuredContent.reference}});
 }else{
   const args={action:'open_revision',reference,expectedSource};
   const denied=await draft(args,{...headers,'x-uor-draft-key':crypto.randomBytes(32).toString('base64url')});
   assert.ok(denied.isError||!denied.structuredContent?.checkpoint);
   const restored=await draft(args);
   assert.ok(!restored.isError,restored.structuredContent.code);
   const {checkpoint,checkpointBlake3}=restored.structuredContent;
   if(combined)assert.deepEqual(checkpoint.operations,route?sequence.slice(0,1):sequence);
   else {
   assert.equal(checkpoint.operations.length,2);
   assert.equal(checkpoint.operations[1].value.contract,'expression.dispatch.v1');
   assert.equal(checkpoint.operations[0].op,'defineProjection');
   }
   const receipt=await rebuild({view:'bundle',checkpoint,checkpointBlake3,...(route&&!rebinding?{edits:sequence.slice(1)}:{})});
   const {bundle,releaseReady}=receipt;
   assert.equal(releaseReady,false);
   const done={bundle:sha(JSON.stringify(bundle)),kernel:bundle.manifest.sha256};
   if(instances){
     const {parameters}=await import('./replay-inputs.mjs');
     const response=await call({...parameters(receipt),instance:receipt.bundleBlake3},'prism_verify_testnet');
     assert.ok(!response.isError,response.structuredContent.code);
     const selected=response.structuredContent;
     assert.equal(selected.startup.nextState,'OfflineReady');
     assert.equal(selected.subject.kernelSha256,done.kernel);
     done.instance=selected.instance;
   }
   process.send({done});
 }
 process.disconnect();
}else{
 const {capturedPosts}=await import('./fixtures.mjs');
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
 const raw=publicKey.export({format:'jwk'}).x,key=crypto.randomBytes(32).toString('base64url');
 async function session(reference){
   const stamp=Buffer.from(JSON.stringify({sub,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const msg='uor1.'+stamp;
   const headers={authorization:'Bearer '+msg+'.'+crypto.sign(null,Buffer.from(msg),privateKey).toString('base64url'),'x-uor-draft-key':key};
   const child=fork(process.argv[1],process.argv.slice(2),{env:{},stdio:['ignore','ignore','pipe','ipc'],execArgv:['--max-old-space-size=2500','--permission',
      ...[...(instances?['tests/testnet-instances-inputs.mjs','tests/replay-inputs.mjs']:sharedForms?['tests/form-contract-inputs.mjs']:rebinding?['tests/rebind-inputs.mjs']:namedRoutes?['tests/named-routes-inputs.mjs']:protocol?['tests/protocol-inputs.mjs','tests/sealed-inputs.mjs']:sealed?['tests/sealed-inputs.mjs']:route?['tests/route-inputs.mjs']:scoped?['tests/interface-inputs.mjs']:compose?['tests/compose-inputs.mjs']:policy?['tests/policy-inputs.mjs']:records?['tests/records-inputs.mjs']:relations?['tests/relation-inputs.mjs']:manifest?['tests/manifest-inputs.mjs']:receipts?['tests/receipts-inputs.mjs']:decisions?['tests/decisions-inputs.mjs']:measure?['tests/measure-inputs.mjs']:factor?['tests/factor-inputs.mjs']:evaluator?['tests/evaluator-inputs.mjs']:planner?['tests/plan-inputs.mjs']:readers?['tests/read-inputs.mjs']:integrated?['tests/integrated-inputs.mjs','tests/audit-inputs.mjs']:[]),...(instances||planner||readers?[]:workspace?['tests/workspace-inputs.mjs','tests/publication-inputs.mjs','tests/sequence.mjs']:[publication?'tests/publication-inputs.mjs':'tests/sequence.mjs']),'tests/authoring-restart.mjs','tests/runtime.mjs','package.json',file].map(f=>'--allow-fs-read='+f)]});
   let last='',result;
   child.stderr.on('data',v=>last=(last+v).slice(-750));
   child.on('message',async m=>{
     if(m.done){result=m.done;return}
     assert.ok(m.url.startsWith('https://rekor.sigstore.dev/api/v1/'));
     if(reference)assert.notEqual(m.url,'https://rekor.sigstore.dev/api/v1/log/entries');
     const r=await fetch(m.url,{method:m.method,body:m.body});
     child.send({id:m.id,status:r.status,text:await r.text()});
   });
   child.send({raw,headers,reference});
   const [code]=await once(child,'exit');
   assert.equal(code,0,last);assert.ok(result);
   return result;
 }
 const {reference}=await session();
 assert.match(reference,/^edit-[0-9a-f]{64}@[0-9a-f]{64,128}$/);
 assert.equal(capturedPosts.length,1);
 console.log('Writer exited. One sealed fixture entry.');
 const opened=await session(reference);
 const check=JSON.parse(fs.readFileSync(instances?'build/testnet-instances-report.json':sharedForms?'build/form-contract-review.json':rebinding?'build/rebind-review.json':namedRoutes?'build/named-routes-review.json':protocol?'build/protocol-review.json':sealed?'build/sealed-review.json':route?'build/route-review.json':scoped?'build/interface-review.json':compose?'build/compose-review.json':policy?'build/policy-review.json':records?'build/records-review.json':relations?'build/relation-review.json':manifest?'build/manifest-review.json':receipts?'build/receipts-review.json':decisions?'build/decisions-review.json':measure?'build/measure-review.json':factor?'build/factor-review.json':evaluator?'build/evaluator-edit-review.json':planner?'build/plan-review.json':readers?'build/read-review.json':integrated?'build/integrated-review.json':workspace?'build/workspace-review.json':publication?'build/publication-review.json':'build/authoring-review.json'));
 const final=instances?{kernel:check.selectedKernel}:sharedForms?check.second:rebinding?check.after:namedRoutes?check.journals.at(-1):receipts?check.observations.at(-1):decisions||measure||factor?check.results.at(-1):planner?check.results[1]:publication?check.results.at(-1):check.revisions[1];
 assert.equal(combined?bootstrap:check.parent,sha(fs.readFileSync(file)));
 if(instances)assert.equal(opened.instance,check.instance);
 else assert.equal(opened.bundle,final.bundle);
 assert.equal(opened.kernel,final.kernel);
 assert.equal(capturedPosts.length,1);
 console.log('New process rejected the wrong key, reopened by reference and regenerated',opened.bundle);
}
