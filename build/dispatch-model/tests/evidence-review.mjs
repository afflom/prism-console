// Exercise the independent publisher verifier against the exact development
// subject. The transient reviewer only authenticates this isolated test run.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {readObservationFiles,rebuildReviewSubject,reviewEvidence} from '../verifier/evidence-review.mjs';
import {restoreEvidenceBodies,openWorkspaceEvidence,saveWorkspaceEvidence,withWorkspaceSession} from '../verifier/workspace-evidence.mjs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
const raw=readFileSync('build/input-requirements-seed.json');
const subject=createHash('sha256').update(raw).digest('hex');
const directory=join('build/workspace-probes',subject);
const files=readObservationFiles(directory);
const context=await rebuildReviewSubject(raw,readFileSync('build/factor-seed.json'),[],raw);
const review=(inputs,final,auth)=>reviewEvidence(context,raw,inputs,final,auth);
const request=(await review(files)).signingRequest;
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const payload=Buffer.from(request.payloadBase64,'base64');
const pae=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]);
assert.ok(pae.equals(Buffer.from(request.dssePaeBase64,'base64')));
const envelope={payloadType:request.payloadType,payloadBase64:request.payloadBase64,
 signatureBase64:sign(null,pae,privateKey).toString('base64'),publicKeyRaw:publicKey.export({format:'jwk'}).x};
const auth={envelope,publicKey},accepted=await review(files,undefined,auth);
assert.equal(accepted.signatureVerified,true);
assert.deepEqual(accepted.standards,{profiles:36,positive:36,negative:79});
assert.deepEqual(accepted.capabilities.failed,['runtime.accepted']);
assert.equal(accepted.capabilities.passed,10);assert.equal(accepted.releaseReady,false);
assert.equal(accepted.scope,'detached-observations');
assert.equal(accepted.reviewedAdmission.allPassed,false);
assert.equal(accepted.reviewedAdmission.plantedDefectsCaught,52);
assert.equal(accepted.reviewedAdmission.contradictions.length,4);
const rejected=[];
async function refuses(name,invoke,expected){await assert.rejects(invoke,expected,name);rejected.push(name)}
const verify=e=>review(files,undefined,{publicKey,envelope:e});
await refuses('untrusted reviewer',()=>review(files,undefined,{envelope,publicKey:generateKeyPairSync('ed25519').publicKey}),/trusted key/);
await refuses('payload type',()=>verify({...envelope,payloadType:'text/plain'}));
await refuses('signature on payload rather than PAE',()=>verify({...envelope,signatureBase64:sign(null,payload,privateKey).toString('base64')}),/signature/);
await refuses('missing signature',()=>verify({...envelope,signatureBase64:''}));
await refuses('other signed subject',()=>verify({...envelope,payloadBase64:Buffer.from('{}').toString('base64')}),/artifacts/);
for(const name of Object.keys(files)){
 const changed={...files,[name]:Buffer.concat([files[name],Buffer.from(' ')])};
 await refuses(name+' bytes',()=>review(changed,undefined,auth),/artifacts/);
}
await refuses('unlisted observation',()=>review({...files,extra:Buffer.from('{}')},undefined,auth),/Unexpected observation files/);
await refuses('unsigned scope upgrade',()=>review(files,raw,auth),/artifacts/);
await refuses('pending evidence bodies',()=>review(files,raw),/incorrect evidence type/);
const body=JSON.parse(raw);
for(const path of context.identified.reviewSubject.evidence)
 body.assets[path].bodyText=readFileSync('../../work/live_artifacts__'+path.split('/').at(-1),'utf8');
const historicalFinal=Buffer.from(JSON.stringify(body)),paths=context.identified.reviewSubject.evidence;
const historicalBodies=Object.fromEntries(paths.map(path=>[path,body.assets[path].bodyText]));
assert.ok(restoreEvidenceBodies(raw,paths,historicalBodies).equals(historicalFinal));
for(const docs of [{[paths[0]]:historicalBodies[paths[0]]},{...historicalBodies,extra:'other'}])
 assert.throws(()=>restoreEvidenceBodies(raw,paths,docs),/Evidence paths differ/);
assert.throws(()=>restoreEvidenceBodies(raw,paths,{...historicalBodies,[paths[1]]:{}}),/exact evidence document text/);
await refuses('prior release evidence',()=>review(files,historicalFinal),/evidence version mismatch/);
let prematureWrites=0;
await refuses('detached signature on attached private package',()=>saveWorkspaceEvidence(async()=>{prematureWrites++},
 context,raw,files,envelope,publicKey,historicalFinal),/Signed review differs/);
assert.equal(prematureWrites,0);
const changed=JSON.parse(files.standards);
changed.records[0].artifactKappa='blake3:'+'0'.repeat(64);
await refuses('unrelated tested artifact',()=>review({...files,standards:Buffer.from(JSON.stringify(changed))}));
const account=generateKeyPairSync('ed25519'),owner='uor://afflom',rawKey=account.publicKey.export({format:'jwk'}).x;
const publisherDirectory=fixtureDirectory({subject:owner,role:'maintainer',publicKey:{raw:rawKey}});
const draftKey=randomBytes(32).toString('base64url'),url=new URL('https://prism.uor.foundation/mcp');
const bundle=context.candidate,host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function session(portable,operation,key=draftKey){
 const claim='uor1.'+Buffer.from(JSON.stringify({sub:owner,publicKeyRaw:rawKey,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const token=claim+'.'+sign(null,Buffer.from(claim),account.privateKey).toString('base64url');
 const runtime=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const compiled=portable?{parsed:host.parseWasmPortable(runtime.wasmBytes)}:await host.compileKernel(runtime.wasmBytes);
 const kernel={...runtime,compiled,publisherDirectory};
 const transport=(input,init)=>{const request=new Request(input,init);return host.runKernelRequest(kernel,null,request,new URL(request.url))};
 return withWorkspaceSession(url,token,key,transport,operation);
}
const saved=await session(false,call=>saveWorkspaceEvidence(call,context,raw,files,envelope,publicKey));
const writes=capturedPosts.length;
assert.ok(writes>2,'Expected a multipart private review');
const restored=await session(true,call=>openWorkspaceEvidence(call,context,raw,saved.reference,publicKey));
assert.deepEqual(restored,saved.verified);assert.deepEqual(restored,accepted);
await refuses('wrong private workspace key',()=>session(false,
 call=>openWorkspaceEvidence(call,context,raw,saved.reference,publicKey),randomBytes(32).toString('base64url')));
await refuses('wrong review reference',()=>session(false,
 call=>openWorkspaceEvidence(call,context,raw,saved.reference.replace(/review-./,s=>s==='review-0'?'review-1':'review-0'),publicKey)));
assert.equal(capturedPosts.length,writes,'Recovery wrote to the ledger');
writeFileSync(join(directory,'evidence-review-check.json'),JSON.stringify({scope:'Disposable reviewer key and isolated observations',
 verified:accepted,workspace:{nativeSave:true,portableRecovery:true,privateArtifactRecords:writes,readOnlyRecovery:true,archivedEvidenceBodiesReassembled:paths.length,unverifiedAttachmentWrites:prematureWrites},rejected},null,2)+'\n',{mode:0o600});
