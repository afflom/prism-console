// Isolated publisher, no provider or external ledger access.
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fixtureDirectory,loadHost,sourcePath} from './runtime.mjs';
import {parentCheckpoint} from './handoff-checkpoint.mjs';
import {parameters} from './replay-inputs.mjs';
import {replaceWidth,checkpointWidth} from './chunk-policy-authoring.mjs';
import {sha} from '../verifier/hosted-browser.mjs';
const [root,parent]=process.argv.slice(2);
const {openMaterialized}=await import(resolve(root,'publisher/materialized.mjs'));
const {readTestnetOrigin}=await import(resolve(root,'verifier/testnet-origin.mjs'));
const {initialize,openStorage}=await import(resolve(root,'publisher/storage.mjs'));
const checkpoint=process.argv.includes('--checkpoint');
const signal=checkpoint||process.argv.includes('--signal');
const bytes=readFileSync(checkpoint?'build/common-parent.json':signal?'build/common-signal.json':'build/common-replay.json'),imageSha256=sha(bytes);
assert.equal(imageSha256,checkpoint?'daad11ddc2f610a29ad5a5e14d082f3ef892b5777837dbcf095eaa9638c7e0c2':signal?'ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501':'d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01');
process.env.PRISM_DISPOSABLE_IMAGE_SHA256=imageSha256;
const fixture=parentCheckpoint(parent);
const doc=JSON.parse(bytes),source=JSON.parse(doc.assets[sourcePath].bodyText);
const {proposalIpns:ipns}=JSON.parse(doc.assets['/mcp-snapshot.json'].bodyText);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {replayEffect};');
const directory={...fixtureDirectory(),issuedCertificates:fixture.issuedCertificates};
const staging=process.argv.includes('--staging'),button=staging||process.argv.includes('--button');
const author=generateKeyPairSync('ed25519'),subject='uor://fixture-reviewer',publicKeyRaw=author.publicKey.export({format:'jwk'}).x;
if(button)directory.issuedCertificates.push(...fixtureDirectory({subject,publicKey:{raw:publicKeyRaw},role:'maintainer'}).issuedCertificates);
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
const modelBytes=readFileSync('tests/peer-origin.json');
const {origin,peerAudience}=readTestnetOrigin(modelBytes,'ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8');
const ledgerSha256=randomBytes(32).toString('hex'),folder=mkdtempSync(join(tmpdir(),'replay-')),database=join(folder,'ledger');
const review=staging?await (await import('./replay-staging.mjs')).localStaging({
 root,origin,imageSha256,ledgerSha256,modelBytes,directory,doc,signal,checkpoint}):null;
let worker;
try{
 initialize(database,ledgerSha256);
 const restart=async()=>{
   await worker?.close();
   const db=openStorage(database,ledgerSha256);
   const installation=Object.freeze({origin,peerAudience,ledgerId:ledgerSha256,workspaceLedger:db.service,
     jwksPath:'/oauth/identity/jwks.json'});
   const runtime=await openMaterialized(doc,doc.assets['/artifacts/edge-translator-shim.js'].bodyText,imageSha256,installation);
   const env={PRISM_DIRECTORY:directory,PRISM_WORKSPACE_LEDGER:db.service,PRISM_LEDGER_ID:ledgerSha256};
   worker={close:db.close,fetch:req=>runtime.fetch(req,env)};
 };
 await restart();
 const slot={origin,image:bytes,installed:{origin,imageSha256,ledger:{ledgerSha256}},fetch:req=>review&&new URL(req.url).pathname==='/reviewed-successor'?
   review.fetch(req,worker):worker.fetch(req),restart};
 await fixture.restore(slot);
 async function call(name,args,draftKey){
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const auth=button?{authorization:'Bearer '+msg+'.'+sign(null,Buffer.from(msg),author.privateKey).toString('base64url')}:{};
   const res=await slot.fetch(new Request(origin+'/mcp',{method:'POST',headers:{...auth,...(draftKey?{'x-uor-draft-key':draftKey}:{}),'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));
   assert.equal(res.status,200);
   assert.equal(res.headers.get('x-prism-installation'),imageSha256);
   assert.equal(res.headers.get('x-prism-ledger'),ledgerSha256);
   const {result,error}=await res.json();
   assert.ok(result&&!result.isError,error?.message??result?.structuredContent?.code);
   return result.structuredContent;
 }
 if(button){
   const {runButton}=await import('./replay-button.mjs');
   await runButton({slot,subject,publicKeyRaw,author,edits,source,doc,call,staging,signal,review,checkpoint});
 }else{
   const built=await call('prism_compile',{action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:doc.manifest.sourceBlake3}});
   assert.equal(sha(JSON.stringify(built.bundle)),checkpoint?'e74acbe89dddfbf19cce04747372356ac274e6a746294095d601d2a261107895':signal?'80a3fba7351298a8776130345d8ae9c9a9fa6cd0dc178cf41dc8bca1517d3c5f':'f43589e531150b41273e8dda4e2fee7413e94595dab800cee11f10ee134023bd');
   console.log('Four edits',sha(JSON.stringify(built.bundle)));
   writeFileSync(checkpoint?'build/parent-successor.json':signal?'build/signal-successor.json':'build/replay-successor.json',JSON.stringify(built.bundle));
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
