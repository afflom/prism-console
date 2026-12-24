// End-to-end test for the independent Testnet staging review module.
// Exercises the real verifier, admission engine, authenticated mountTestnet
// gateway, and Chromium's emitted attachSuccessor code with zero mocked
// /reviewed-successor responses. Uses disposable keys only; never eligible
// for stable review, approval, promotion, or cross-installation replay.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parse} from 'acorn';
import {chromium} from 'playwright';
import {blake3} from '@noble/hashes/blake3';
import {mountTestnet} from '../publisher/gateway.mjs';
import {initialize} from '../publisher/storage.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {clientFixtureSha256,reviewCapabilityVectors} from '../verifier/capability-vectors.mjs';
import {observationFiles,payloadType,signingBytes} from '../verifier/evidence-review.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {verifyReleaseSignature,verifySubmission} from '../verifier/release-evidence.mjs';
import {reviewCandidate,reviewDecision} from '../verifier/release-statements.mjs';
import {
  STAGING_PREDICATE_TYPE,
  STAGING_SCOPE,
  installationBinding,
  prepareTestnetStaging,
  verifyTestnetStaging,
} from '../verifier/testnet-staging-review.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {reviewPins} from './measurement-images.mjs';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const signStatement=(statement,privateKey,publicKeyRaw)=>{
 const payload=Buffer.from(canonical(statement));
 return {
   payloadType,
   publicKeyRaw,
   payloadBase64:payload.toString('base64'),
   signatureBase64:sign(null,signingBytes(payload),privateKey).toString('base64'),
 };
};
const bearer=(subject,key)=> {
 const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key.x,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 return msg+'.'+sign(null,Buffer.from(msg),key.privateKey).toString('base64url');
};

async function replayCapabilityReport(raw){
 const bundle=JSON.parse(raw);
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const client=JSON.parse(readFileSync('tests/chatgpt-client.json'));
 const ids=['client.document','client.loopback','client.secret','resource.origin','issuer.binding',
   'runtime.accepted','runtime.externalRejected','media.accepted','media.noRefusalRejected','manifest.coverage','observer.coverage'];
 const engines=[],previous=globalThis.fetch;
 let metadata,requests=[];
 globalThis.fetch=async url=>{
   requests.push(String(url));
   assert.equal(String(url),client.client_id);
   return Response.json(metadata??{},{status:metadata?200:404});
 };
 try{
   for(const portable of [false,true]){
     const cases=[];
     engines.push({engine:portable?'portable':'native',cases});
     const assets=new Map(decoded.assets);
     const call=await boot(host,decoded.wasmBytes,assets,portable);
     for(const [label,doc,extra] of [
       ['client fixture',client,[]],
       ['missing',null,['client.document']],
       ['identifier',{...client,client_id:'https://another.example/client.json'},['client.document']],
       ['secret',{...client,client_secret:'forbidden'},['client.document']],
       ['issuer',client,['issuer.binding']],
     ]){
       metadata=doc;requests=[];
       if(label==='issuer'){
         const path='/artifacts/oauth-protocol-model.json',old=assets.get(path);
         const changed=JSON.parse(bundle.assets[path].bodyText);
         changed.authorizationServerMetadata.issuer='https://another.example';
         const text=JSON.stringify(changed);
         assets.set(path,{...old,bodyText:text,body:Buffer.from(text)});
       }
       const result=(await call({},'prism_replay_vectors')).structuredContent;
       const failed=result.checks.filter(x=>!x.pass).map(x=>x.id).sort();
       assert.deepEqual(result.checks.map(x=>x.id),ids);
       assert.deepEqual(failed,[...extra].sort(),label);
       assert.equal(result.allPassed,failed.length===0);
       const graph=(await call({query:'query { replayPrismVectors }',variables:{}},'execute_graphql')).structuredContent;
       assert.deepEqual(graph.data.replayPrismVectors,result);
       assert.deepEqual(requests,[client.client_id,client.client_id]);
       const summarize=r=>({checks:r.checks.map(x=>[x.id,x.pass]),allPassed:r.allPassed,passed:r.replayedChecksPassed,fetched:r.externalCimdFetched});
       cases.push({label,mcp:summarize(result),graphql:summarize(graph.data.replayPrismVectors)});
     }
   }
 }finally{globalThis.fetch=previous}
 assert.deepEqual(engines[0].cases,engines[1].cases);
 const report={bundleSha256:sha(raw),kernelSha256:sha(decoded.wasmBytes),clientSha256:sha(readFileSync('tests/chatgpt-client.json')),
   scope:'Isolated metadata fixture and candidate vectors',engines};
 reviewCapabilityVectors(report,{bundleSha256:sha(raw),kernelSha256:sha(decoded.wasmBytes)},clientFixtureSha256);
 return report;
}

const candidatePath='build/declared-runtime.json';
const pin=reviewPins['declared-runtime'];
const raw=readFileSync(candidatePath);
assert.equal(sha(raw),pin);
const installedImagePath='build/publisher-unsigned-review.json';
const installedBytes=readFileSync(installedImagePath);
const installedSha=sha(installedBytes);
assert.equal(installedSha,'23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294');

const capabilityReport=await replayCapabilityReport(raw);
const capabilityTranscriptReport=JSON.parse(readFileSync('build/declared-runtime-capability-transcript-report.json')).report;
const files=Object.fromEntries(Object.entries(observationFiles).map(([key,file])=>[
 key,
 key==='capabilities'?Buffer.from(canonical(capabilityReport)):readFileSync('build/declared-runtime-probes/'+file),
]));

const dir=mkdtempSync(join(tmpdir(),'testnet-staging-review-'));
let gateway,browser;
try{
 const makeActor=(subject,role,revoked=false,issuer='uor://uor.foundation')=>{
   const pair=generateKeyPairSync('ed25519');
   const jwk=pair.privateKey.export({format:'jwk'});
   return {
     subject,
     privateKey:pair.privateKey,
     publicKey:pair.publicKey,
     x:jwk.x,
     certificate:{subject,issuer,publicKey:{raw:jwk.x},role,revoked},
   };
 };
 const reviewer=makeActor('uor://staging-reviewer','maintainer');
 const maintainer=makeActor('uor://direct-maintainer','maintainer');
 const contributor=makeActor('uor://contributor','contributor');
 const operator=makeActor('uor://operator','operator');
 const revoked=makeActor('uor://revoked-maintainer','maintainer',true);
 const agent=makeActor('uor://direct-maintainer/agents/helper','maintainer');
 const directory=fixtureDirectory(
   reviewer.certificate,
   maintainer.certificate,
   contributor.certificate,
   revoked.certificate,
   agent.certificate,
 );

 const {model,keys}=await disposableIssuer();
 const installedSrc=JSON.parse(JSON.parse(installedBytes).assets['/artifacts/prism-workspace-source.json'].bodyText);
 const installedClient=JSON.parse(JSON.parse(installedBytes).assets['/oauth/client-metadata.json'].bodyText);
 const installedOrigin=installedSrc.runtime.issuer.discovery.issuer;
 Object.assign(model,{origin:installedOrigin,peerAudience:installedOrigin,client:installedClient});
 const {origin}=model;
 const modelBytes=Buffer.from(canonical(model)),modelSha256=sha(modelBytes);
 const spec=modeledRequest(installedBytes,modelBytes,{modelSha256,imageSha256:installedSha});
 const requestSha256=sha(canonical(spec));
 const modelPath=join(dir,'model.json'),packageDirectory=join(dir,'package'),database=join(dir,'ledger.sqlite');
 writeFileSync(modelPath,modelBytes);
 const packageManifestSha256=execFileSync(process.execPath,[
   'bootstrap/package-slot.mjs',packageDirectory,'--model-materialized',
   modelPath,modelSha256,installedImagePath,installedSha,requestSha256,
 ],{encoding:'utf8'}).trim();
 const slotSha256=sha(randomBytes(32)),ledgerSha256=sha(randomBytes(32));
 const pins={origin,imageSha256:installedSha,ledgerSha256,slotSha256,requestSha256,packageManifestSha256};
 initialize(database,ledgerSha256);

 const prepared=await prepareTestnetStaging({
   raw,pin,files,capabilityReport,capabilityTranscriptReport,
   installation:pins,directory,reviewer:reviewer.subject,publicKey:reviewer.publicKey,
 });
 const envelope=signStatement(prepared.statement,reviewer.privateKey,reviewer.x);
 const stagingInput={
   raw,pin,files,final:prepared.final,envelope,capabilityReport,capabilityTranscriptReport,
   installation:pins,directory,reviewer:reviewer.subject,publicKey:reviewer.publicKey,
 };
 const verified=await verifyTestnetStaging(stagingInput);
 assert.equal(prepared.statement.predicateType,STAGING_PREDICATE_TYPE);
 assert.equal(prepared.statement.predicate.scope,STAGING_SCOPE);
 assert.equal(prepared.statement.predicate.eligibleForStable,false);
 assert.equal(prepared.statement.predicate.releaseReady,false);
 assert.equal(prepared.statement.predicate.changeStable,false);
 assert.equal(prepared.statement.predicate.stagingBinding.journeys,null);
 assert.equal(verified.review.signatureVerified,true);
 assert.equal(verified.review.scope,STAGING_SCOPE);
 assert.equal(verified.review.eligibleForStable,false);
 assert.equal(verified.review.releaseReady,false);
 assert.equal(sha(prepared.final),'497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb');

 // 1. Must never pass stable verification, approval, promotion, or candidate review.
 const stableTrust={directory,reviewer:reviewer.subject,publicKey:reviewer.publicKey,capabilityReport};
 assert.throws(()=>verifyReleaseSignature(prepared.context,raw,stableTrust,{files,final:prepared.final,envelope}),
   /Signed review differs/);
 await assert.rejects(verifySubmission(prepared.context,raw,stableTrust,{files,final:prepared.final,envelope}),
   /Signed review differs/);
 assert.throws(()=>reviewCandidate(prepared.statement,'uor://uor/containers',
   prepared.statement.predicate.parentRevision,[],'summary','1.52.0',[]),assert.AssertionError);
 for(const kind of ['approval','promotion']){
   assert.throws(()=>reviewDecision(prepared.statement,kind,'uor://uor/containers','0'.repeat(80),
     {candidateRevision:'0'.repeat(64),releaseKappa:'blake3:'+'0'.repeat(64),targetVersion:'1.52.0'},
     prepared.statement.predicate.parentRevision),assert.AssertionError);
 }

 // 2. Cross-installation and directory replay refusals.
 for(const field of Object.keys(pins)){
   const changed=field==='origin'?'https://other-review.test':sha('other-'+field);
   await assert.rejects(verifyTestnetStaging({...stagingInput,installation:{...pins,[field]:changed}}),
     /Signed review differs/);
 }
 for(const badOrigin of ['https://prism.uor.foundation','https://wrong.workers.dev','http://review.test','https://review.test:8443']){
   assert.throws(()=>installationBinding({...pins,origin:badOrigin},directory),/isolated HTTPS/);
 }
 assert.throws(()=>installationBinding({...pins,ledgerSha256:'0'.repeat(64)},directory),/Zero ledger/);
 for(const badDir of [
   fixtureDirectory(),
   fixtureDirectory(reviewer.certificate,reviewer.certificate),
   fixtureDirectory({...reviewer.certificate,revoked:true}),
   fixtureDirectory({...reviewer.certificate,role:'contributor'}),
   fixtureDirectory({...reviewer.certificate,role:'operator'}),
   fixtureDirectory({...reviewer.certificate,issuer:'uor://other'}),
 ]){
   await assert.rejects(verifyTestnetStaging({...stagingInput,directory:badDir}),
     /unique in publisher directory|lacks active publisher authority|Signed review differs/);
 }
 await assert.rejects(verifyTestnetStaging({...stagingInput,directory:fixtureDirectory(...directory.issuedCertificates.map(c=>c.certificate),makeActor('uor://extra','viewer').certificate)}),
   /Signed review differs/);

 // 3. Signature and evidence tampering refusals.
 const badSig=Buffer.from(envelope.signatureBase64,'base64');
 badSig[0]^=1;
 await assert.rejects(verifyTestnetStaging({...stagingInput,envelope:{...envelope,signatureBase64:badSig.toString('base64')}}),
   /Invalid review signature/);
 await assert.rejects(verifyTestnetStaging({...stagingInput,final:Buffer.concat([prepared.final,Buffer.from(' ')])}),
   assert.AssertionError,'trailing byte on final distribution');
 const [w,t]=prepared.context.identified.reviewSubject.evidence;
 for(const [path,label,change] of [
   [w,'witness failed',{allPassed:false}],
   [w,'witness contradictory',{contradictions:['unverified']}],
   [w,'witness stale',{kernelSha256:'0'.repeat(64)}],
   [t,'transcript failed',{negativeTestsFailed:1}],
   [t,'transcript contradictory',{contradictions:['unverified']}],
   [t,'transcript stale',{kernelSha256:'0'.repeat(64)}],
 ]){
   const copy=JSON.parse(prepared.final);
   const doc=JSON.parse(copy.assets[path].bodyText);
   copy.assets[path].bodyText=JSON.stringify({...doc,...change});
   const tamperedFinal=Buffer.from(JSON.stringify(copy));
   const tamperedStmt={
     ...prepared.statement,
     subject:prepared.statement.subject.map(s=>
       s.name==='final-bundle.json'?{...s,digest:{sha256:sha(tamperedFinal)}}:
       s.name===path?{...s,digest:{sha256:sha(Buffer.from(copy.assets[path].bodyText))}}:s),
     predicate:{...prepared.statement.predicate,finalBundleSha256:sha(tamperedFinal)},
   };
   const tamperedEnv=signStatement(tamperedStmt,reviewer.privateKey,reviewer.x);
   await assert.rejects(verifyTestnetStaging({...stagingInput,final:tamperedFinal,envelope:tamperedEnv}),
     /Signed review differs|failed or pending|Failed capability tests|Contradictory evidence|Stale kernel/,label);
 }

 // 4. Real authenticated mountTestnet gateway tests.
 let active={...pins};
 const resolveActive=async site=>{assert.equal(site,origin);return active};
 const bindings={database,directory,openid:{keys}};
 await assert.rejects(mountTestnet({packageDirectory,pins,resolveActive,bindings,successor:stagingInput,stagingSuccessor:stagingInput}),
   /both stable and staging/);
 await assert.rejects(mountTestnet({packageDirectory,pins,resolveActive,bindings,stagingSuccessor:{...stagingInput,installation:{...pins,ledgerSha256:sha('other')}}}),
   /another installation/);
 gateway=await mountTestnet({packageDirectory,pins,resolveActive,bindings,stagingSuccessor:stagingInput});

 const s=prepared.context.identified.reviewSubject;
 const lookup={parentRevision:s.parentRevision,reviewSubjectBlake3:prepared.context.identified.reviewSubjectBlake3,bundleSha256:pin};
 const post=(body,headers={})=>gateway.fetch(new Request(origin+'/reviewed-successor',{
   method:'POST',
   headers:{origin,'content-type':'application/json',...headers},
   body:JSON.stringify(body),
 }));
 assert.equal((await post(lookup)).status,403);
 for(const badActor of [contributor,revoked,agent]){
   assert.equal((await post(lookup,{authorization:'Bearer '+bearer(badActor.subject,badActor)})).status,403);
 }
 assert.equal((await post(lookup,{origin:'https://elsewhere.test',authorization:'Bearer '+bearer(maintainer.subject,maintainer)})).status,403);
 for(const field of Object.keys(lookup)){
   assert.equal((await post({...lookup,[field]:'0'.repeat(64)},{authorization:'Bearer '+bearer(maintainer.subject,maintainer)})).status,409);
 }
 const okRes=await post(lookup,{authorization:'Bearer '+bearer(maintainer.subject,maintainer)});
 assert.equal(okRes.status,200);
 assert.equal(okRes.headers.get('x-prism-ledger'),ledgerSha256);
 const okBody=await okRes.json();
 assert.equal(okBody.finalBundleSha256,sha(prepared.final));
 assert.equal(okBody.documents.length,2);
 assert.equal(okBody.standards.independent,true);
 assert.equal(okBody.standards.allPassed,true);

 // 5. Real Chromium executing the emitted attachSuccessor straight against gateway.fetch.
 const script=JSON.parse(raw).assets['/manager-app.js'].bodyText;
 const names=['UOR_TE','UOR_B3_IV','UOR_B3_PERM','uorBlake3Hex','canonJsonStr','uorSha256Hex',
   'releaseDigest','sameRecord','requireMatch','attachSuccessor','handoffModel','handoffRule',
   'admittedSuccessors','graphValue','reviewStep','testnetReview'];
 const code=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body
   .filter(n=>names.includes(n.id?.name??n.declarations?.[0]?.id?.name))
   .map(n=>script.slice(n.start,n.end));
 assert.equal(code.length,names.length);

 browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 const page=await browser.newPage();
 let activeToken=bearer(maintainer.subject,maintainer);
 await page.route('**/*',async route=>{
   const req=route.request();
   const url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/'){
     return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>staging-test</title>'});
   }
   const headers=new Headers(req.headers());
   headers.set('origin',origin);
   const reply=await gateway.fetch(new Request(req.url(),{
     method:req.method(),
     headers,
     body:req.postDataBuffer()??undefined,
   }));
   const outHeaders=Object.fromEntries(reply.headers.entries());
   return route.fulfill({status:reply.status,headers:outHeaders,body:Buffer.from(await reply.arrayBuffer())});
 });
 await page.goto(origin);
 await page.addScriptTag({content:code.join('\n')+'\nasync function buildBearer(){return "Bearer "+window.token;}'});
 const b3Hex=bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex');
 const outputs=Object.fromEntries(Object.entries(JSON.parse(raw).assets).map(([path,item])=>[
   path,b3Hex(item.bodyText!==undefined?Buffer.from(item.bodyText):Buffer.from(item.bodyBase64,'base64'))
 ]));
 const receipt={
   releaseReady:false,
   parentRevision:s.parentRevision,
   reviewSubject:s,
   reviewSubjectBlake3:prepared.context.identified.reviewSubjectBlake3,
   bundleBlake3:s.bundleBlake3,
   outputsBlake3:s.outputsBlake3,
   kernel:{sha256:s.kernelSha256},
   outputs,
 };
 await page.evaluate(({text,receipt,token})=>{
   window.releaseInput={bundle:JSON.parse(text),receipt};
   window.token=token;
 },{text:raw.toString(),receipt,token:activeToken});
 const attached=await page.evaluate(async ledger=>{
   const res=await attachSuccessor(window.releaseInput,ledger);
   const finalText=JSON.stringify(res.bundle);
   return {
     finalSha256:await uorSha256Hex(UOR_TE.encode(finalText)),
     finalReviewSubjectBlake3:res.receipt.reviewSubjectBlake3,
     releaseReady:res.receipt.releaseReady,
     docs:res.receipt.reviewSubject.evidence.length,
   };
 },ledgerSha256);
 assert.deepEqual(attached,{
   finalSha256:sha(prepared.final),
   finalReviewSubjectBlake3:verified.materialized.reviewSubjectBlake3,
   releaseReady:false,
   docs:2,
 });
 for(const badActor of [contributor,revoked,agent]){
   await page.evaluate(t=>{window.token=t},bearer(badActor.subject,badActor));
   await assert.rejects(page.evaluate(ledger=>attachSuccessor(window.releaseInput,ledger),ledgerSha256),
     /Independent verification pending/);
 }
 // Resolve-active drift fails closed (503) in Chromium.
 await page.evaluate(t=>{window.token=t},activeToken);
 active={...pins,ledgerSha256:sha('drifted')};
 await assert.rejects(page.evaluate(ledger=>attachSuccessor(window.releaseInput,ledger),ledgerSha256),
   /Independent verification pending/);
 active={...pins};

 // Reopened gateway does not inherit stagingSuccessor.
 const reopened=await gateway.reopen(directory);
 gateway=reopened;
 assert.equal((await gateway.fetch(new Request(origin+'/reviewed-successor',{method:'POST'}))).status,404);
 console.log(JSON.stringify({
   scope:STAGING_SCOPE,
   predicateType:STAGING_PREDICATE_TYPE,
   candidateSha256:pin,
   finalSha256:sha(prepared.final),
   installedSha256:installedSha,
   stableRefused:true,
   scmRefused:true,
   crossInstallationRefused:7,
   tamperRefused:6,
   browserAttached:true,
   eligibleForStable:false,
   releaseReady:false,
 }));
}finally{
 await browser?.close();
 await gateway?.close();
 rmSync(dir,{recursive:true,force:true});
}
