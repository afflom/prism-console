import {boot,loadHost,fixtureDirectory} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {headRequests} from '../verifier/publisher-head.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {images,imageFile,pinnedImage,reportPrefix} from '../verifier/publisher-images.mjs';
const original=pinnedImage===images.integrated[1];
const bytes=readFileSync(original?'build/publisher-'+images.scm[0]+'.json':imageFile);
const pin=original?images.scm[1]:pinnedImage;
const {query,variables,ks,kb,kbb,kc}=headRequests(bytes,pin);
const b=JSON.parse(bytes);
const args={query,variables};
const {privateKey,publicKey}=generateKeyPairSync('ed25519'),key=publicKey.export({format:'jwk'}).x;
const subject='uor://bridge-reviewer';
const directory=fixtureDirectory({subject,role:'maintainer',publicKey:{raw:key}});
const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
const k=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const run=await boot(host,k.wasmBytes,k.assets,false,directory);
const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
const res=await run(args,'execute_graphql','tools/call',{authorization});
const h=res.structuredContent?.data?.prepareKernelHead;
assert.ok(h?.prepared);
assert.ok(h.dssePaeBase64&&!h.paeBase64&&!h.payloadType);
const app=b.assets['/manager-app.js'].bodyText;
function span(a,z){
 const i=app.indexOf(a),j=app.indexOf(z,i);
 assert.ok(i>=0&&j>i,a);
 return app.slice(i,j);
}
const protocol=JSON.parse(span('const reviewProtocol=','};').slice('const reviewProtocol='.length)+'}');
// Run the generated pre-signing block, stopping at its custody boundary.
// No signer or ledger transport is made available to the block.
const env={reviewProtocol:protocol,b64d:s=>Buffer.from(s,'base64'),UOR_TE:new TextEncoder(),
 requireMatch:(ok,message)=>assert.ok(ok,message),sameRecord:(a,b)=>canonical(a)===canonical(b),
 wasmSha:ks,wasmB3:kb,nextBundleB3:kbb,wasmBytes:Buffer.from(b.wasmBase64,'base64'),
 nextVer:variables.v,blobTag:variables.bt,kbMeta:{chunks:kc}};
const modeled=app.includes('const handoffModel=');
const dependencies=modeled?
 span('const handoffModel=',';function isReceipt(')+';'+
 span('function graphValue(','function checkGraphValue(')+
 span('function handoffRule(','function measured(')+
 span('function joinBytes(','function resumePins(')+
 span('function sameBytes(','async function displayHandoff('):'';
const review=new Function(...Object.keys(env),'khRes',dependencies+
 span('function preparedStatement(','let confirmedReview')+
 span('const khWire=','requireDraft();')+'return khPrep.paeBase64;');
function check(head,overrides={}){
 return review(...Object.values({...env,...overrides}),{prepareKernelHead:head});
}
function exercise(h){
 assert.equal(check(h),h.dssePaeBase64);
 const changed=structuredClone(h.statement);
 changed.predicate.version='1.51.0';
 const missing=structuredClone(kc);missing.pop();
 const invalid=[
  [{...h,dssePaeBase64:'AA=='}],[{...h,paeBase64:'AA=='}],[{...h,prepared:false}],
  [{...h,payloadType:'text/plain'}],[{...h,statement:changed}],[{...h,tagSha256:'0'.repeat(64)}],
  [h,{nextVer:'1.51.0'}],[h,{kbMeta:{chunks:missing}}],[h,{kbMeta:{chunks:[...kc].reverse()}}],
  [h,{nextBundleB3:'blake3:'+'0'.repeat(64)}],[h,{wasmSha:'0'.repeat(64)}]
 ];
 for(const args of invalid)assert.throws(()=>check(...args),assert.AssertionError);
 return invalid.length;
}
const refusals=exercise(h);
const assembly={};
if(process.argv.includes('--assembly')){
 const result=JSON.parse(readFileSync(reportPrefix+'assembly-input.json'));
 assert.equal(result.assembled,true);
 const publisher=result.kernelHead;
 const publisherRefusals=exercise(publisher);
 const replay=JSON.parse(readFileSync(reportPrefix+'assembly-report.json'));
 const publisherPayloadSha256=createHash('sha256').update(publisher.payloadBase64,'base64').digest('hex');
 assert.equal(replay.bundleSha256,pin);
 assert.equal(replay.payloadSha256,publisherPayloadSha256);
 assert.equal(replay.verifiedHeadSeal,true);
 assert.equal(replay.verifiedDssePae,true);
 // The two controllers issue their own receipts and admission seals.
 // Compare every other field, including the complete ordered chunk list.
 function subject(head){
   const {predicate,...statement}=head.statement;
   const {rtKappa,admissionSealSha256,emissionReceipt,...fields}=predicate;
   const {admissionKernelVersion,specVersion,...receipt}=emissionReceipt;
   assert.equal(head.admissionKernelVersion,admissionKernelVersion);
   assert.equal(head.specVersion,specVersion);
   assert.equal(head.rtKappa,rtKappa);
   assert.equal(head.admissionSealSha256,admissionSealSha256);
   return {statement,fields,receipt};
 }
 assert.deepEqual(subject(publisher),subject(h));
 assembly.comparison={candidateController:h.admissionKernelVersion,publisherController:publisher.admissionKernelVersion,
   publisherPayloadSha256,publisherRefusals,
   sameSubject:true,identicalSigningBytes:h.dssePaeBase64===publisher.dssePaeBase64};
}
assert.equal(capturedPosts.length,0);
const report={bundleSha256:pin,bytes:bytes.length,kernelSha256:ks,version:h.statement.predicate.version,
  bundleChunks:kc.length,verifiedSigningBytes:true,refusals,ledgerWrites:0,...assembly,
  scope:assembly.comparison?'Generated SCM pre-signing checks with captured publisher assembly and isolated candidate controller':
    'Generated SCM pre-signing block with the candidate GraphQL kernel and an isolated maintainer',releaseReady:false};
writeFileSync((original?'build/publisher-':reportPrefix)+'scm-report.json',JSON.stringify(report,null,2)+'\n');
console.log(report);
