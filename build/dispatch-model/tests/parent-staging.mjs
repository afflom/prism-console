// Full size first-upgrade rehearsal. No network, operator keys or promotion.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {generateKeyPairSync,createHash,sign,verify,createPublicKey} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {headRequests} from '../verifier/publisher-head.mjs';
import {imageFile,pinnedImage as releasePin} from '../verifier/publisher-images.mjs';
import {publisherResolver,controlPin} from './publisher-resolver.mjs';
import {capturedPosts,fixtureFetch} from './fixtures.mjs';
const attached=process.argv.includes('--parent-evidence');
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await parentStaging(readFileSync(process.argv.includes('--parent-control')?'build/publisher-parent-control.json':imageFile),process.argv[2]);
export async function parentStaging(raw,verifier,exercise,selected){
 const control=process.argv.includes('--parent-control');
 const measured=process.argv.includes('--measured-runtime');
 if(measured){
   assert.ok(!control&&!attached&&selected===undefined&&typeof exercise==='function');
   selected='497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb';
 }else if(selected!==undefined){
   assert.match(selected,/^[0-9a-f]{64}$/);
   assert.ok(!control&&!attached&&!exercise);
 }
 const pinnedImage=selected??(control?controlPin:releasePin);
 const {stageInputs}=await import(verifier);
 assert.ok(selected||control||attached||process.argv.includes('--view')||process.argv.includes('--testnet'));
 const sha=x=>createHash('sha256').update(x).digest('hex');
 const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');

 const {assembly,query,variables}=headRequests(raw,pinnedImage);
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x,subject='uor://fixture-parent';
 const certificate={subject,publicKey:{raw:publicKeyRaw},issuer:'uor://uor.foundation',role:'maintainer',
  revoked:false,attestedClaims:[{role:'maintainer',issuer:'uor://uor'}]};
 assert.equal(capturedPosts.length,0);
 const fixture=await publisherResolver(raw,fixtureFetch,false,[{certificate}],'fixture-directory',undefined,selected?{receiverPin:selected}:false);
 const send=await fixture.open('parent');
 let id=0;
 async function call(name,args){
  const claim='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),privateKey).toString('base64url');
  const msg={jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}};
  const res=await send('/mcp',{method:'POST',headers:{'content-type':'application/json',authorization},body:JSON.stringify(msg)});
  const body=await res.json();
  if((control||measured)&&exercise&&res.status===400&&[-32002,-32602].includes(body.error?.code))return {httpStatus:400,rpcError:body.error};
  assert.equal(res.status,200,JSON.stringify(body).slice(0,180));
  return body.result.structuredContent;
 }
 const gql=(query,variables={})=>call('execute_graphql',{query,variables});
 const who=await call('who_am_i',{});
 assert.equal(who.authenticated,true);
 const queue=()=>gql('query { workspace { version revision } releaseProposals { candidateUuid targetVersion status logIndex } }');
 const before=await queue();
 assert.deepEqual(before.data.releaseProposals,[]);
 const graphql=(await gql(query,variables)).data.prepareKernelHead;
 const {kernelHead}=await call('prism_compile',assembly);
 const parse=part=>JSON.parse(Buffer.from(part.payloadBase64,'base64'));
 console.log('GraphQL and MCP versions',parse(graphql).predicate.version,parse(kernelHead).predicate.version);
 assert.equal(parse(graphql).predicate.version,'1.51.0');
 const head=parse(kernelHead).predicate;
 for(const key of ['kernelSha256','kernelBlake3','kernelBundleBlake3','bytes','blobTagSha256','requiredChunkTags'])
  assert.deepEqual(head[key],assembly[key]);
 assert.equal(parse(kernelHead).predicate.version,'1.52.0');
 assert.deepEqual(parse(kernelHead).predicate.kernelChunks,assembly.kernelChunks);
 function signed(payloadBase64){
  const bytes=Buffer.from(payloadBase64,'base64'),payloadType='application/vnd.in-toto+json';
  const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+bytes.length+' '),bytes]);
  return {payloadType,payloadBase64,publicKeyRaw,signatureBase64:sign(null,pae,privateKey).toString('base64')};
 }
 async function stage(part,head=false){
  const {path,tagSha256,blake3,emissionReceipt,admissionSealSha256,payloadBase64}=part;
  const {predicate,subject:subjects}=parse(part);
  assert.equal(subjects[0].digest.sha256,tagSha256);
  assert.equal(predicate.rtKappa,b3('uor://uor/prisms/admission-controller@7.8.0'));
  assert.equal(admissionSealSha256,sha(['uor-admitted-stage-v1',path,blake3,tagSha256,emissionReceipt.emissionTagSha256,predicate.rtKappa].join(':')));
  assert.equal(predicate.admissionSealSha256,admissionSealSha256);
  assert.deepEqual(predicate.emissionReceipt,emissionReceipt);
  if(!head){
    for(const k of ['path','chunkIndex','chunkCount','blake3','rawBytes','uorcChunkBase64'])assert.ok(predicate[k]===part[k],k);
  }
  const count=capturedPosts.length;
  const res=await gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',{d:signed(payloadBase64)});
  const artifactUuid=res.data?.stageReleaseArtifact?.artifactUuid;
  if(!artifactUuid){
    assert.equal(capturedPosts.length,count);
    const match=/^ADMISSION_REJECTED \[([A-Z0-9_]+)\]/.exec(res.errors?.[0]?.message);
    assert.ok(match,JSON.stringify(res).slice(0,200));
    const failure={path,index:part.chunkIndex??null,code:match[1]};
    console.log(failure);
    refused.push(failure);
    return null;
  }
  assert.equal(artifactUuid,'3f28651b144fe93c'+sha(Buffer.from(payloadBase64,'base64')));
  assert.equal(capturedPosts.length,count+1);
  const posted=capturedPosts[count].spec.content.envelope;
  assert.equal(posted.payloadType,'application/vnd.in-toto+json');
  assert.ok(Buffer.from(posted.payload,'base64').toString()===payloadBase64);
  assert.equal(posted.signatures.length,1);
  const signature=posted.signatures[0];
  const key=createPublicKey(Buffer.from(signature.publicKey,'base64'));
  assert.equal(key.export({format:'jwk'}).x,publicKeyRaw);
  const sig=Buffer.from(Buffer.from(signature.sig,'base64').toString(),'base64');
  assert.ok(verify(null,Buffer.from(part.dssePaeBase64,'base64'),key,sig));
  return {kind:head?'kernel-head':'chunk',predicateSha256:sha(canonical(predicate)),artifactUuid,label:path,path,
    ...(head?{sha256:part.sha256}:{}),blake3,tagSha256,emissionReceipt,admissionSealSha256};
 }
 async function encode(part){
  const {path,contentType,chunkIndex,chunkCount,rawBytes}=part;
  const bytes=Buffer.from(part.uorcChunkBase64,'base64').subarray(-32-rawBytes,-32);
  const result=await call('prism_encode_uorc_stage',{path,contentType,chunkIndex,chunkCount,contentBase64:bytes.toString('base64'),maxChunkBytes:38000});
  assert.equal(result.chunks?.length,1,JSON.stringify(result).slice(0,120));
  const [chunk]=result.chunks;
  for(const key of ['path','contentType','chunkIndex','chunkCount','rawBytes','blake3','tagSha256','uorcChunkBase64'])
    assert.ok(chunk[key]===part[key],key);
  return stage(chunk);
 }
 const refused=[],rows=[];
 for(const part of stageInputs(raw)){
  rows.push(await encode(part));
  if(rows.length%50===0)console.log('Checked',rows.length);
 }
 rows.unshift(await stage(kernelHead,true));
 console.log('Attempts',rows.length,'refused',refused.length,'posts',capturedPosts.length);
 assert.deepEqual(await queue(),before);
 assert.deepEqual(fixture.unknown,[]);
 const expectedFailures=[
  {path:'/artifacts/runtime-capabilities.json',index:0,code:'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN'},
  {path:'/artifacts/standards-conformance-witness.json',index:0,code:'UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN'},
  {path:'/artifacts/capability-conformance-transcript.json',index:0,code:'UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN'}
 ];
 if(selected){
   assert.equal(rows.length,Array.from(stageInputs(raw)).length+1);
   assert.equal(rows.filter(row=>!row).length,refused.length);
 }else{
   assert.deepEqual(refused,control?[]:attached?expectedFailures.slice(0,1):expectedFailures);
   assert.equal(rows.length,control?397:attached?398:396);
 }
 assert.equal(rows[0].kind,'kernel-head');
 const accepted=rows.filter(Boolean);
 assert.equal(new Set(accepted.map(r=>r.artifactUuid)).size,rows.length-refused.length);
 const bundle=accepted.filter(r=>r.path==='/kernel/uor-kernel-bundle.json');
 assert.deepEqual(bundle.map(({tagSha256,blake3})=>({tagSha256,blake3})),assembly.kernelChunks);
 const report={scope:'Archived 1.51.0 kernel and translator with disposable directory and in-memory ledger',
  bundleSha256:pinnedImage,controller:'7.8.0',graphqlVersion:parse(graphql).predicate.version,
  assemblyVersion:parse(kernelHead).predicate.version,attempts:rows.length,verifiedPosts:capturedPosts.length,
  acceptedRowsSha256:sha(canonical(accepted)),bundleParts:bundle.length,refused,queueUnchanged:true,submitted:false};
 writeFileSync('build/parent-staging-'+pinnedImage.slice(0,8)+'.json',JSON.stringify(report,null,2)+'\n');
 if(exercise){
   assert.ok(control||measured);
   await exercise({certificate,rows,report,encode,gql,call,queue,signed});
   assert.deepEqual(fixture.unknown,[]);
 }
 return {certificate,rows,report};
}
