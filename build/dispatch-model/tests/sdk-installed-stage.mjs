// Exercise local staging on the disposable 1.52 installation. This does
// not provide an independent approval, sign a proposal or promote a head.
import {parseExpressionAt} from 'acorn';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,createPublicKey,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {browserOptions} from '../verifier/release-evidence-handoff.mjs';

const [browser,stable]=process.argv.slice(2).map(p=>resolve(p));
const load=(root,file)=>import(pathToFileURL(join(root,file)));
const {withDisposableWorkspace}=await load(browser,'tests/disposable-workspace.mjs');
const {stageInputs}=await load(stable,'verifier/stable-release.mjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const b3=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
const image='23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294';
assert.equal(process.env.PRISM_DISPOSABLE_IMAGE_SHA256??image,image);
process.env.PRISM_DISPOSABLE_IMAGE_SHA256=image;
const raw=readFileSync('build/measured-successor.json');
assert.equal(sha(raw),'5b1bcc27350618a19c14a0ae49439598f4f4b9989a8742de3be801a0679f2a70');
const bundle=JSON.parse(raw),wasm=Buffer.from(bundle.wasmBase64,'base64');
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const subject='uor://test-review/agents/staging',publicKeyRaw=publicKey.export({format:'jwk'}).x;
const certificate={issuer:'uor://uor.foundation',subject,publicKey:{raw:publicKeyRaw},role:'maintainer',revoked:false};
await withDisposableWorkspace(async slot=>{
 const {installed,workspace,directory}=slot;
 assert.equal(installed.imageSha256,image);
 assert.equal(sha(slot.image),image);
 const ledger=installed.ledger.ledgerSha256;
 const db=new DatabaseSync(join(workspace,'ledger.sqlite'),{readOnly:true});
 const count=()=>db.prepare('SELECT COUNT(*) AS n FROM entries').get().n;
 const initial=count();
 let id=0;
 async function call(name,args){
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
   const res=await slot.fetch(new Request(installed.origin+'/mcp',{method:'POST',
     headers:{authorization,'content-type':'application/json',accept:'application/json, text/event-stream'},
     body:JSON.stringify({jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}})}));
   assert.equal(res.status,200);
   assert.equal(res.headers.get('x-prism-installation'),image);
   assert.equal(res.headers.get('x-prism-ledger'),ledger);
   const rpc=await res.json();
   assert.equal(rpc.id,id);
   assert.ok(rpc.result&&!rpc.result.isError,name+' '+JSON.stringify(rpc.error??rpc.result?.structuredContent)?.slice(0,160));
   return rpc.result.structuredContent;
 }
 async function gql(query,variables={}){
   const result=await call('execute_graphql',{query,variables});
   assert.ok(!result.errors?.length,JSON.stringify(result.errors)?.slice(0,160));
   return result.data;
 }
 const queue=()=>gql('query {workspace {version revision} releaseProposals {candidateUuid status}}');
 const from64=s=>Buffer.from(s,'base64');
 async function stage(payloadBase64){
   const text=from64(payloadBase64);
   const payloadType='application/vnd.in-toto+json';
   const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+text.length+' '),text]);
   const d={payloadType,payloadBase64,publicKeyRaw,signatureBase64:sign(null,pae,privateKey).toString('base64')};
   const result=await gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',{d});
   const uuid=result.stageReleaseArtifact.artifactUuid;
   assert.equal(uuid,'3f28651b144fe93c'+sha(text));
   return uuid;
 }
 try{
   const before=await queue();
   assert.equal(before.workspace.version,'1.52.0');
   // Use the actual version and parent returned by the installed controller.
   const {operatorDraft}=await load(browser,'tests/operator-successor.mjs');
   const {operatorSuccessor}=await load(browser,'verifier/agent-successor.mjs');
   const {providerSelection}=await load(browser,'verifier/combined-origin.mjs');
   const origin=providerSelection(['--candidate','b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909']);
   const {bytes,edits}=await operatorDraft(browser,slot,origin);
   assert.equal(sha(bytes),'98ab664e70cdbe2644fef25b11aa4253685149b1711d2c3987eb11434a84c7e1');
   const installedImage=JSON.parse(slot.image);
   const context={view:'handoff',expectedSource:installedImage.manifest.sourceBlake3,includeUploads:true,
     edits,summary:'Review a Testnet model edit',operations:[{op:'upsert_concern',prism:'otel',payload:{
       id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}]};
   const plan=await call('prism_compile',{action:'rebuild_workspace',context});
   operatorSuccessor(slot.image,context,bytes).compare(plan);
   const {targetVersion}=plan.finish.arguments;
   const script=installedImage.assets['/manager-app.js'].bodyText;
   assert.ok(script.includes('Release parent or version mismatch.|same receipt.parentRevision live.revision|is newer true'));
   assert.ok(script.includes('"newer":["newer","version","live.version"]},"check":"release","do":"stageRelease"'));
   assert.ok(script.includes("case'newer':return cmpSemver(a,b)>0;"));
   const start=script.indexOf('function cmpSemver(');
   assert.ok(start>=0);
   const compare=runInNewContext('('+script.slice(start,parseExpressionAt(script,start,{ecmaVersion:'latest'}).end)+')');
   assert.ok(compare('1.52.0','1.51.0')>0);
   assert.equal(plan.parentRevision,before.workspace.revision);
   assert.equal(targetVersion,before.workspace.version);
   assert.equal(compare(targetVersion,before.workspace.version),0);
   console.log('Matching parent, version not newer',plan.parentRevision,targetVersion,before.workspace.version);
   const kc=[],ids=[];
   for(const part of stageInputs(raw)){
     const {path,contentType,chunkIndex,chunkCount}=part;
     const contentBase64=from64(part.uorcChunkBase64).subarray(-32-part.rawBytes,-32).toString('base64');
     const encoded=await call('prism_encode_uorc_stage',{path,contentType,chunkIndex,chunkCount,contentBase64,maxChunkBytes:38000});
     assert.equal(encoded.chunks.length,1);
     const [chunk]=encoded.chunks;
     assert.ok(chunk.payloadBase64===part.payloadBase64&&chunk.dssePaeBase64===part.dssePaeBase64,'Encoding mismatch '+path+' '+chunkIndex);
     ids.push(await stage(chunk.payloadBase64));
     assert.equal(count(),initial+ids.length);
     if(path==='/kernel/uor-kernel-bundle.json')kc.push({tagSha256:part.tagSha256,blake3:part.blake3});
     if(ids.length===1)await slot.restart();
     if(ids.length%50===0)console.log('Staged',ids.length);
   }
   assert.equal(kc.length,218);
   const query='mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!,$model:String!,$compression:String!){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt,modelKappa:$model,compressionModelKappa:$compression)}';
   const variables={model:bundle.manifest.modelKappa,compression:bundle.manifest.compressionModelKappa,
     ks:sha(wasm),kb:b3(wasm),kbb:b3(raw),b:wasm.length,kc,rt:kc.map(x=>x.tagSha256),
     bt:sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uor-edge-kernel-blob-v1:'+sha(wasm))};
   const {prepareKernelHead}=await gql(query,variables);
   ids.unshift(await stage(prepareKernelHead.payloadBase64));
   assert.equal(ids.length,395);
   await slot.restart();
   assert.deepEqual(await queue(),before);
   assert.equal(count(),initial+ids.length);
   assert.equal(db.prepare('SELECT id FROM identity').get().id,ledger);
   const get=db.prepare('SELECT body FROM entries WHERE uuid=?');
   const receipts=ids.map(artifactUuid=>{
     const row=JSON.parse(get.get(artifactUuid).body).spec.content.envelope;
     const [{sig,publicKey:pem}]=row.signatures;
     const key=createPublicKey(from64(pem)).export({format:'jwk'}).x;
     assert.equal(key,publicKeyRaw);
     const payloadBase64=from64(row.payload).toString();
     assert.equal(artifactUuid,'3f28651b144fe93c'+sha(from64(payloadBase64)));
     return {artifactUuid,envelope:{payloadType:row.payloadType,payloadBase64,publicKeyRaw:key,signatureBase64:from64(sig).toString()}};
   });
   const {reviewStage}=await browserOptions({stable,directory,browser:{successorBytes:raw}},slot.image,installed);
   const rows=reviewStage(receipts);
   assert.equal(rows.length,395);
   assert.throws(()=>reviewStage(receipts.slice(1)),assert.AssertionError);
   assert.throws(()=>reviewStage(receipts.with(1,receipts[2])),assert.AssertionError);
   console.log(JSON.stringify({image,successor:sha(raw),records:rows.length,kernelParts:kc.length,
     inventorySha256:sha(canonical(rows)),liveVersion:before.workspace.version,targetVersion,restarts:2,queueChanged:false,submitted:false}));
 }finally{db.close()}
},undefined,[{certificate}]);
