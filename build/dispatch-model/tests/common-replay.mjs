// Isolated publisher, no provider or external ledger access.
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
// The SDK driver captures loopback fetch before runtime disables worker egress.
import {reviewDelegation} from './replay-delegation.mjs';
import {fixtureDirectory,loadHost,sourcePath} from './runtime.mjs';
import {parentCheckpoint} from './handoff-checkpoint.mjs';
import {parameters} from './replay-inputs.mjs';
import {replaceWidth,checkpointWidth} from './chunk-policy-authoring.mjs';
import {sha} from '../verifier/hosted-browser.mjs';
const [root,parent]=process.argv.slice(2);
const {openMaterialized}=await import(resolve(root,'publisher/materialized.mjs'));
const {readTestnetOrigin}=await import(resolve(root,'verifier/testnet-origin.mjs'));
const {initialize,openStorage}=await import(resolve(root,'publisher/storage.mjs'));
const packaged=process.argv.includes('--package');
const machine=process.argv.includes('--with-machine');
const inventory=process.argv.includes('--with-inventory');
const navigation=inventory||machine||process.argv.includes('--with-navigation');
const draftOnly=process.argv.includes('--draft-only');
const draft=draftOnly||process.argv.includes('--with-draft');
assert.ok(!(draftOnly&&navigation));
const preview=draft||navigation||process.argv.includes('--with-preview');
const delegation=preview||process.argv.includes('--with-delegation');
if(preview||delegation)assert.ok(packaged,'Combined review requires --package');
const peer=process.argv.includes('--peer-inventory');
const compact=peer||packaged||process.argv.includes('--compact');
const bound=compact||process.argv.includes('--bound');
const checkpoint=bound||process.argv.includes('--checkpoint');
const signal=checkpoint||process.argv.includes('--signal');
const bytes=readFileSync(peer?'build/peer-inventory.json':compact?'build/inventory-browser.json':bound?'build/bound-browser.json':checkpoint?'build/common-parent.json':signal?'build/common-signal.json':'build/common-replay.json'),imageSha256=sha(bytes);
assert.equal(imageSha256,peer?'ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9':compact?'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90':bound?'07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416':checkpoint?'daad11ddc2f610a29ad5a5e14d082f3ef892b5777837dbcf095eaa9638c7e0c2':signal?'ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501':'d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01');
process.env.PRISM_DISPOSABLE_IMAGE_SHA256=imageSha256;
const fixture=parentCheckpoint(parent);
const doc=JSON.parse(bytes),source=JSON.parse(doc.assets[sourcePath].bodyText);
const {proposalIpns:ipns}=JSON.parse(doc.assets['/mcp-snapshot.json'].bodyText);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {replayEffect};');
const directory={...fixtureDirectory(),issuedCertificates:fixture.issuedCertificates};
const staging=packaged||process.argv.includes('--staging'),button=staging||process.argv.includes('--button');
const author=generateKeyPairSync('ed25519'),subject='uor://fixture-reviewer',publicKeyRaw=author.publicKey.export({format:'jwk'}).x;
if(button)directory.issuedCertificates.push(...fixtureDirectory({subject,publicKey:{raw:publicKeyRaw},role:'maintainer'}).issuedCertificates);
const previewKeys=preview?(await import('./replay-combined.mjs')).provisionPreview(directory):null;
const state={publisherDirectory:directory};
const request={op:'fetch_ipns',path:'/proposals.json',ipns};
assert.equal((await host.replayEffect(state,request)).status,200);
for(const change of [{path:'/other'},{ipns:'remote'},{path:'proposals.json'}])
 await assert.rejects(host.replayEffect(state,{...request,...change}),/not permitted/);
await assert.rejects(host.replayEffect({},request));
const pair=generateKeyPairSync('ed25519'),text='local checkpoint';
const verify={op:'ed25519_verify',text,publicKeyRaw:pair.publicKey.export({format:'jwk'}).x,
 signatureBase64:sign(null,Buffer.from(text),pair.privateKey).toString('base64')};
assert.deepEqual(await host.replayEffect(state,verify),{ok:true});
assert.deepEqual(await host.replayEffect(state,{...verify,text:'altered'}),{ok:false});
await assert.rejects(host.replayEffect(state,{...verify,text:'uor_cap1.fake'}),/not permitted/);
const records=JSON.parse(readFileSync('models/compiler-release-lineage.json'));
const first=[records[0],replaceWidth(source.runtime.services['compiler.chunks'])];
const edits=[...first,records[1],checkpointWidth(first)];
const disposable=bound?await (await import(resolve(root,'tests/disposable-issuer.mjs'))).disposableIssuer():null;
const modelBytes=bound?Buffer.from(JSON.stringify(disposable.model)):readFileSync('tests/peer-origin.json');
const {origin,peerAudience}=readTestnetOrigin(modelBytes,bound?sha(modelBytes):'ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8');
const folder=mkdtempSync(join(tmpdir(),'replay-')),database=join(folder,'ledger');
const authorization=bound?{origin,resource:origin+'/mcp',redirectUri:origin+'/oauth/callback',clientId:origin+'/oauth/client-metadata.json',
 key:{...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'private-mcp'}}:undefined;
let worker;
try{
 const signed=packaged?await (await import('./replay-package.mjs')).signedReplay({
   root,folder,bytes,modelBytes,imageSha256,disposable,directory,authorization}):null;
 const compareMachine=machine?await signed.reviewMachine():null;
 const batch=inventory?await (await import('./replay-inventory.mjs')).reviewInventory({bytes,signed,directory,peer}):null;
 const previous=batch?.previous??[];
 const ledgerSha256=signed?.pins.ledgerSha256??randomBytes(32).toString('hex');
 const review=staging&&!draftOnly?await (await import('./replay-staging.mjs')).localStaging({
 root,origin,imageSha256,ledgerSha256,modelBytes,directory,doc,signal,checkpoint,bound,compact,peer,pins:signed?.pins}):null;
 if(!signed)initialize(database,ledgerSha256);
 const restart=async()=>{
   await worker?.close();
   if(signed){worker=await signed.mount(review?.stagingSuccessor);return}
   if(bound){
     const {openCommonSlot}=await import(resolve(root,'publisher/common-slot.mjs'));
     worker=await openCommonSlot({origin,modelBytes,modelSha256:sha(modelBytes),database,ledgerSha256,
       bytes,imageSha256,directory,openid:{keys:disposable.keys},authorization});
     return;
   }
   const db=openStorage(database,ledgerSha256);
   const installation=Object.freeze({origin,peerAudience,ledgerId:ledgerSha256,workspaceLedger:db.service,
     jwksPath:'/oauth/identity/jwks.json'});
   const runtime=await openMaterialized(doc,doc.assets['/artifacts/edge-translator-shim.js'].bodyText,imageSha256,installation);
   const env={PRISM_DIRECTORY:directory,PRISM_WORKSPACE_LEDGER:db.service,PRISM_LEDGER_ID:ledgerSha256};
   worker={close:db.close,fetch:req=>runtime.fetch(req,env)};
 };
 await restart();
 const slot={origin,image:bytes,installed:signed?.installed??{origin,imageSha256,ledger:{ledgerSha256}},fetch:req=>!signed&&review&&new URL(req.url).pathname==='/reviewed-successor'?
   review.fetch(req,worker):worker.fetch(req),restart};
 const initial=batch?batch.part:navigation?await (await import('./replay-navigation.mjs')).reviewNavigation({
   bytes,installation:slot.installed,gateway:slot.fetch,restart}):null;
 const resume=draftOnly?null:await fixture.restore(slot,{resumeSelected:preview,previous});
 async function call(name,args,draftKey,agentPage){
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,...(bound?{aud:origin+'/mcp'}:{}),iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const auth=button?{authorization:'Bearer '+msg+'.'+sign(null,Buffer.from(msg),author.privateKey).toString('base64url')}:{};
   const send=agentPage?async req=>{
     const response=await agentPage.evaluate(async init=>{
       const r=await fetch('/mcp',init);
       return {headers:Object.fromEntries(r.headers),status:r.status,text:await r.text()};
     },{method:req.method,headers:Object.fromEntries(req.headers),body:await req.text()});
     return new Response(response.text,response);
   }:slot.fetch;
   const res=await send(new Request(origin+'/mcp',{method:'POST',headers:{...auth,...(draftKey?{'x-uor-draft-key':draftKey}:{}),'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));
   assert.equal(res.status,200);
   assert.equal(res.headers.get('x-prism-installation'),imageSha256);
   assert.equal(res.headers.get('x-prism-ledger'),ledgerSha256);
   const {result,error}=await res.json();
   assert.ok(result&&!result.isError,error?.message??result?.structuredContent?.code);
   return result.structuredContent;
 }
 const handoff=draft?{author,call,initial:source.parentRevision}:null;
 if(draftOnly){
   const {reviewPreview}=await import('./replay-combined.mjs');
   await reviewPreview(slot,previewKeys,null,null,handoff);
 }else if(button){
   const {runButton}=await import('./replay-button.mjs');
   let stable,reviewStage;
   if(bound&&staging){
     const releaseRoot=resolve(parent,'../../../build/dispatch-model');
     stable=await import(resolve(releaseRoot,'verifier/stable-release.mjs'));
     const {browserOptions}=await import(resolve(root,'verifier/release-evidence-handoff.mjs'));
     ({reviewStage}=await browserOptions({stable:releaseRoot,directory,browser:{successorBytes:review.final}},bytes,slot.installed));
   }
   const submission=await runButton({slot,previous,subject,publicKeyRaw,author,edits,source,doc,call,staging,signal,review,checkpoint,bound,compact,directory,stable,reviewStage,packaged});
   if(delegation){
     const result=await reviewDelegation({bytes,installation:slot.installed,authorization,gateway:slot.fetch,restart});
     assert.equal(result.ledgerSha256,ledgerSha256);
     console.log('J-33 verified',result.responsesChecked,'ledger responses',result.responsesOffLedger,'off ledger');
   }
   if(preview){
     await resume();
     const {reviewPreview}=await import('./replay-combined.mjs');
     const report=await reviewPreview(slot,previewKeys,submission,initial,handoff);
     if(machine)compareMachine(report);
   }
 }else{
   const built=await call('prism_compile',{action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:doc.manifest.sourceBlake3}});
   assert.equal(sha(JSON.stringify(built.bundle)),peer?'ee481a58e072ccccbd32a97353abec9b388495f23e89793392750e97932ad789':compact?'b49e4ad42f19bc89592e61a5713138e23364fb35c174c02be70caad28fa61a03':bound?'8664246ea7d4819ac6131a976b0310ba4f9a92b5924f8d0abd35636e119aec8a':checkpoint?'e74acbe89dddfbf19cce04747372356ac274e6a746294095d601d2a261107895':signal?'80a3fba7351298a8776130345d8ae9c9a9fa6cd0dc178cf41dc8bca1517d3c5f':'f43589e531150b41273e8dda4e2fee7413e94595dab800cee11f10ee134023bd');
   console.log('Four edits',sha(JSON.stringify(built.bundle)));
   writeFileSync(peer?'build/peer-successor.json':compact?'build/compact-successor.json':bound?'build/bound-successor.json':checkpoint?'build/parent-successor.json':signal?'build/signal-successor.json':'build/replay-successor.json',JSON.stringify(built.bundle));
   const result=await call('prism_verify_testnet',parameters(built));
   const schema=JSON.parse(doc.assets['/artifacts/admission-observer-model.json'].bodyText).cloudEventsSchema;
   assert.equal(result.cloudEvent.type,schema.type);
   for(const [key,value] of Object.entries(result.cloudEvent.data))assert.equal(value,result[key]);
   console.log('Revision',result.allPassed,result.userAdmissible,result.replay?.matched,result.specVersion,result.releaseReady);
   assert.equal(result.allPassed,true);
   assert.equal(result.plantedDefectsCaught,52);
   assert.equal(result.plantedDefectsTotal,52);
   assert.equal(result.specVersion,'1.52.0');
   assert.equal(result.reviewSubjectBlake3,built.reviewSubjectBlake3);
   assert.equal(result.userAdmissible,true);
   assert.equal(result.replay.matched,true);
   assert.equal(result.releaseReady,false);
 }
}finally{await worker?.close();rmSync(folder,{recursive:true,force:true})}
