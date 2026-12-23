// Exercise the unchanged resolver entry points, with the network disabled. Disposable
// directory, isolated ledger and grant storage. No publisher traffic.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {chromium} from 'playwright';
import {previewPolicy} from './browser-draft.mjs';
import {fixtureDirectory} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {digest} from '../verifier/lowering.mjs';
import {verifySession} from '../verifier/publisher-session.mjs';
import {grantStorage} from './grant-store.mjs';
import {publisherResolver,origin,reviewPin} from './publisher-resolver.mjs';
import {pinnedImage as defaultPin,imageFile,reportPrefix as prefix} from '../verifier/publisher-images.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const review=process.argv.includes('--studio-review');
const pinnedImage=review?reviewPin:defaultPin;
const raw=fs.readFileSync(review?'build/publisher-studio-review.json':imageFile);
assert.equal(sha(raw),pinnedImage);
const bundle=JSON.parse(raw);
const graphical=process.argv.includes('--publisher-editor');
const recovery=process.argv.includes('--publisher-recovery');
const selection=process.argv.includes('--publisher-selection');
const compatibility=process.argv.includes('--publisher-compatibility');
assert.ok([graphical,recovery,selection,compatibility].filter(Boolean).length<=1);
const subject='uor://bridge-reviewer';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const key=publicKey.export({format:'jwk'}).x;
const directory=fixtureDirectory({subject,publicKey:{raw:key},role:'maintainer'});
import {fixtureBinding} from './rehearsal-ledger.mjs';
const isolated=review||process.argv.includes('--testnet');
const counts={probes:0,reads:0,writes:0};
let escaped=0,connection;
const writesSeen=()=>probe?probe.writes():isolated?counts.writes:capturedPosts.length;
// Recovery starts only the archived translator. It uses the old public
// index to resolve the previous kernel and look up the disposable account.
// Keep these reads local. The generated translator gets no such fallback.
let legacyIndexReads=0;
async function isolatedFallback(url,init){
 if(recovery&&String(url)==='https://rekor.sigstore.dev/api/v1/index/retrieve'&&init.method==='POST'){
   const {hash}=JSON.parse(init.body);
   assert.match(hash,/^sha256:[a-f0-9]{64}$/);
   legacyIndexReads++;
   return Response.json([]);
 }
 escaped++;
 throw Error('Workspace binding bypassed');
}
const draft=randomBytes(32).toString('base64url');
const bearer=()=>{
 const data='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 return 'Bearer '+data+'.'+sign(null,Buffer.from(data),privateKey).toString('base64url');
};
const {storage,tmp}=grantStorage();
const packaged=process.argv.includes('--slot');
if(review)assert.ok(packaged);
if(packaged)assert.ok(isolated&&!compatibility&&!process.argv.includes('--smoke'));
const probe=packaged?await (await import('./slot-probe.mjs')).slotProbe(
 process.argv[process.argv.indexOf('--slot')+1],tmp,origin,raw,review):null;
const reportPrefix=review?'build/studio-slot-':packaged?'build/slot-':prefix;
const detail=probe?{package:probe.evidence}:{};
const env={PRISM_DIRECTORY:directory,PRISM_OPENID:{publisher:directory.publisher,storage}};
async function checkSlot(state){
 const cold=probe.connection();
 const access=async()=>{
   try{
     const response=await cold.send('/mcp-manifest.json',{},env);
     assert.equal(response.status,200);
     assert.equal(await response.text(),bundle.assets['/mcp-manifest.json'].bodyText);
   }finally{await cold.close()}
 };
 if(state==='active')await access();
 else await assert.rejects(access(),/Testnet installation mismatch/);
 (probe.evidence.resolverStates??=[]).push({state,accepted:state==='active'});
}
const fixture=await publisherResolver(raw,isolated?isolatedFallback:globalThis.fetch,recovery,
 compatibility?directory.issuedCertificates:undefined,false,probe&&recovery?checkSlot:undefined,review?'review':false);
const report={...fixture.summary,scope:'Offline signed resolver records, disposable directory, SQLite grants and simulated ledger',engines:[],hostedInstallationVerified:false};
if(probe)Object.assign(report,detail,{scope:'Offline packaged Testnet with disposable directory and persistent SQLite'});
const expectedSource=bundle.manifest.sourceBlake3;
async function checkEditor(send,bindings){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   const errors=[],calls=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin!==origin)return route.abort();
     const response=await send(url,{method:req.method(),headers:req.headers(),body:req.postData()??undefined});
     if(url.pathname==='/mcp')calls.push(req.postDataJSON().params?.name);
     return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
   });
   const directoryBinding={set publisherDirectory(value){bindings.PRISM_DIRECTORY=value}};
   const publisherTitle=isolated||process.argv.includes('--view');
   const controls=await previewPolicy(page,directoryBinding,publisherTitle,origin).catch(async error=>{
     console.error({errors,calls,status:(await page.locator('#workspace-status').textContent()).slice(0,140),
       selected:await page.locator('#workspace-target').inputValue(),value:await page.locator('#workspace-value').inputValue()});
     throw error;
   });
   let {shownPolicy}=controls;
   if(publisherTitle){
     await page.locator('#workspace-target').selectOption('setPublisherTitle');
     const value=page.locator('#workspace-value');
     await value.fill('Publisher service overview');
     await controls.go('preview',/^Previewed/);
     shownPolicy=JSON.parse(await page.locator('#comp-output').textContent());
     assert.deepEqual(shownPolicy.operations,[{op:'setPublisherTitle',value:'Publisher service overview'}]);
   }
   assert.deepEqual(errors,[]);
   assert.ok(calls.includes('prism_compile'));
   return {browser:browser.version(),preview:shownPolicy.operations};
 }finally{await browser.close()}
}
async function checkSelection(manager,call,reopen,selected){
 if(!reopen){
   for(const draftId of ['alpha','beta']){
     const edits=[{op:'setTitle',value:'Testnet '+draftId}];
     const built=await call('prism_compile',{action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource}});
     const saved=await manager('save_revision',{expectedSource,edits,expectedCheckpoint:built.checkpointBlake3});
     assert.equal(saved.sealed,true);
     const entry={reference:saved.reference,instance:built.bundleBlake3};
     const event=(expectedRevision,event,fields={})=>manager('put',{visibility:'private',kind:'testnet-instance-event.v1',
       draftId,expectedRevision,operations:[{event,...fields}]});
     const provisioned=await event('new','provision',entry);
     const started=await event(provisioned.rekorUuid,'start');
     selected.set(draftId,{entry,head:started.rekorUuid,kernel:built.kernel.sha256});
     console.log('Started',draftId);
     globalThis.gc?.();
   }
   assert.notEqual(selected.get('alpha').entry.instance,selected.get('beta').entry.instance);
   return;
 }
 const before=writesSeen();
 const results=[];
 for(const [draftId,{entry,head,kernel}] of selected){
   const list=await manager('list',{kind:'testnet-instances',expectedRevision:head});
   const current=list.instances.find(item=>item.name===draftId);
   assert.equal(current.state,'Running');
   assert.equal(current.head,head);
   assert.deepEqual(current.selected,entry);
   const run=await manager('run_testnet',{draftId,expectedRevision:head,expectedSource,draftState:{owner:subject,head}});
   assert.deepEqual([run.name,run.owner,run.head,run.instance,run.subject.kernelSha256],[draftId,subject,head,entry.instance,kernel]);
   results.push({draftId,instance:run.instance,kernelSha256:kernel});
   console.log('Executed',draftId);
   globalThis.gc?.();
 }
 assert.equal(writesSeen(),before);
 assert.equal(results.length,2);
 return results;
}
const selected=new Map();
let revision,seq=0;
try{
 if(recovery){
   const send=await fixture.open('parent');
   const msg={jsonrpc:'2.0',id:1,method:'tools/list',params:{}};
   const r=await send('/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(msg)});
   assert.equal(r.status,200);
   const {tools}=(await r.json()).result;
   const verbs=tools.find(t=>t.name==='prism_compile').inputSchema.properties.action.enum;
   assert.ok(verbs.includes('rebuild_workspace'));
   const who=await send('/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:bearer()},
     body:JSON.stringify({...msg,method:'tools/call',params:{name:'who_am_i',arguments:{}}})},env);
   const body=await who.json();
   assert.equal(who.status,200);
   assert.ok(body.result);
   const directoryRecognized=body.result.structuredContent?.authenticated===true&&body.result.structuredContent?.uri===subject;
   assert.equal(directoryRecognized,false);
   report.parentEntry={discoveredTools:tools.length,directoryRecognized,...await fixture.rollback()};
   console.log('1.51 translator',report.parentEntry);
 }
 const engines=recovery?[]:compatibility?['parent','native']:selection||packaged&&!graphical?['native','native']:graphical?['native']:['native','portable'];
 for(const engine of engines){
   if(isolated){
     await connection?.close();
     connection=probe?probe.connection():fixtureBinding(tmp,'workspace',directory,counts);
   }
   const worker=probe?connection.send:await fixture.open(engine);
   const bindings={...env,...connection?.env};
   const send=(path,init={})=>worker(path,init,bindings);
   for(const path of ['/','/mcp-manifest.json','/manager-app.js','/artifacts/prism-workspace-source.json','/artifacts/edge-translator-shim.js']){
     const r=await send(path);
     assert.equal(r.status,200,path);
     assert.equal(r.headers.get('x-uor-genesis-substrate'),'dns-uor+rekor+uorc');
     assert.equal(sha(Buffer.from(await r.arrayBuffer())),sha(bundle.assets[path==='/'?'/index.html':path].bodyText));
   }
   async function rpc(method,params,notify=false){
     const id=++seq;
     const r=await send('/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:bearer(),'x-uor-draft-key':draft},
       body:JSON.stringify({jsonrpc:'2.0',...notify?{}:{id},method,params})});
     assert.equal(r.status,notify?202:200,method+' '+params?.name);
     if(notify)return;
     const reply=await r.json();
     assert.equal(reply.id,id);assert.equal(reply.error,undefined);
     return reply.result;
   }
   const call=async(name,args={})=>{
     const result=await rpc('tools/call',{name,arguments:args});
     assert.ok(!result.isError,name+' '+result.structuredContent?.code);
     return result.structuredContent;
   };
   const hello=await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'bridge',version:'1'}});
   assert.equal(hello.protocolVersion,'2025-11-25');
   await rpc('notifications/initialized',{},true);
   const {tools}=await rpc('tools/list',{});
   for(const name of ['prism_compile','prism_workspace_draft','who_am_i'])assert.ok(tools.some(t=>t.name===name),name);
   if(compatibility){
     const edits=[{op:'setTitle',value:'Publisher preview check'}];
     const observed={entry:engine==='parent'?'archived':'generated',tools:tools.length};
     const responses=new Map();
     const probe=()=>verifySession(async(name,args)=>{
       const reply=await rpc('tools/call',{name,arguments:args??{}});
       const value=reply.structuredContent;
       responses.set(args?.action??name,value);
       if(engine==='parent'&&args?.action==='preview_revision')assert.equal(reply.isError,true);
       else assert.ok(!reply.isError);
       if(name==='who_am_i')observed.authenticated=value.authenticated;
       if(args?.action==='rebuild_workspace')observed.checkpointBlake3=value.checkpointBlake3;
       if(args?.action==='preview_revision')observed.preview=value.error??value.checkpointBlake3;
       globalThis.gc?.();
       return value;
     },{subject,expectedSource,edits});
     if(engine==='parent'){
       await assert.rejects(probe,/Revision preview unavailable/);
       assert.equal(observed.preview,'draftId required');
     }else{
       await probe();
       // Replay the same replies with internally consistent but stale source,
       // shared incorrect digest, or a preview body that diverges from its ID.
       const reject=async(change,reason)=>assert.rejects(verifySession(async(name,args)=>{
         const key=args?.action??name;
         const copy=structuredClone(responses.get(key));
         if(copy.checkpoint)change(copy,key);
         return copy;
       },{subject,expectedSource,edits}),reason);
       await reject(reply=>{
         reply.checkpoint.baseSource='blake3:'+'0'.repeat(64);
         reply.checkpointBlake3='blake3:'+digest(reply.checkpoint);
       },/different workspace/);
       await reject(reply=>{reply.checkpointBlake3='blake3:'+'0'.repeat(64)},/Invalid compiler checkpoint digest/);
       await reject((reply,key)=>{
         if(key==='preview_revision')reply.checkpoint.resultSource=expectedSource;
       },/checkpoint bodies disagree/);
       observed.checkpointRefusals=3;
       assert.equal(observed.checkpointBlake3,report.engines[0].checkpointBlake3);
     }
     report.engines.push(observed);
     console.log(observed);
     continue;
   }
   const who=await call('who_am_i');
   assert.equal(who.authenticated,true);assert.equal(who.uri,subject);
   const manager=(action,args)=>call('prism_workspace_draft',{action,...args});
   if(selection){
     report.selected=await checkSelection(manager,call,selected.size>0,selected);
     continue;
   }
   assert.deepEqual((await manager('list',{kind:'testnet-instances'})).instances,[]);
   console.log(engine,'discovery',tools.length,'ledger calls',fixture.reads);
   if(graphical){
     report.editor=await checkEditor(send,bindings);
     console.log('Chromium editor',report.editor);
     continue;
   }
   if(process.argv.includes('--smoke'))continue;
   const edits=[{op:'setTitle',value:'Isolated Testnet'}];
   const before=writesSeen();
   if(!revision){
     const preview=await manager('preview_revision',{expectedSource,edits});
     revision=await manager('save_revision',{expectedSource,edits,expectedCheckpoint:preview.checkpointBlake3});
     assert.equal(revision.sealed,true);
     assert.equal(writesSeen(),before+1);
   }
   const writes=writesSeen();
   const restored=await manager('open_revision',{expectedSource,reference:revision.reference});
   assert.equal(restored.checkpointBlake3,revision.checkpointBlake3);
   assert.deepEqual(restored.checkpoint.operations,edits);
   console.log(engine,'reopened sealed revision');
   globalThis.gc?.();
   const result=await call('prism_compile',{action:'rebuild_workspace',context:{view:'bundle'}});
   const rebuilt=Buffer.from(JSON.stringify(result.bundle));
   assert.ok(rebuilt.equals(raw),'Regeneration changed the installed image');
   assert.equal(writesSeen(),writes);
   report.engines.push({engine,tools:tools.length,revisionReopened:true,rebuiltBytes:rebuilt.length,rebuiltSha256:sha(rebuilt)});
   console.log(engine,'reproduced',rebuilt.length,'bytes');
   globalThis.gc?.();
 }
 assert.deepEqual(fixture.unknown,[]);
 assert.equal(escaped,0);
 if(isolated&&!probe)report.workspaceBinding=counts;
 if(recovery){
   assert.equal(writesSeen(),0);
   fs.writeFileSync(reportPrefix+'recovery-report.json',JSON.stringify({...detail,...fixture.summary,...report.parentEntry,...isolated?{legacyIndexReads}:{},hostedInstallationVerified:false},null,2)+'\n');
 }else if(compatibility){
   assert.equal(writesSeen(),0);
   fs.writeFileSync(reportPrefix+'compatibility-report.json',JSON.stringify({...report,ledgerWrites:0},null,2)+'\n');
 }else if(selection){
   fs.writeFileSync(reportPrefix+'selection-report.json',JSON.stringify({...detail,bundleSha256:pinnedImage,
     selected:report.selected,ledgerWrites:writesSeen(),hostedInstallationVerified:false},null,2)+'\n');
 }else if(graphical){
   assert.equal(writesSeen(),0);
   fs.writeFileSync(reportPrefix+'editor-report.json',JSON.stringify({...detail,bundleSha256:pinnedImage,...report.editor,ledgerWrites:0},null,2)+'\n');
 }else if(!process.argv.includes('--smoke')){
   assert.equal(writesSeen(),1);
   fs.writeFileSync(reportPrefix+'worker-report.json',JSON.stringify({...report,ledgerWrites:writesSeen()},null,2)+'\n');
 }
}finally{await connection?.close();fs.rmSync(tmp,{recursive:true,force:true})}
