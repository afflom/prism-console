import {slotProbe} from './slot-probe.mjs';
import {headRequests} from '../verifier/publisher-head.mjs';
import {canonical} from '../verifier/canonical.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {publisherResolver,origin} from './publisher-resolver.mjs';
import {imageFile,pinnedImage,images} from "../verifier/publisher-images.mjs";
assert.equal(pinnedImage,images.testnet[1]);
const raw=readFileSync(imageFile);

const dir=mkdtempSync(join(tmpdir(),'ledger-'));
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const key=publicKey.export({format:'jwk'}).x,subject='uor://testnet-reviewer';
const directory=fixtureDirectory({subject,role:'maintainer',publicKey:{raw:key}});
let worker,id=0,escaped=0;
async function call(name,args){
 const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
 const response=await worker.send('/mcp',{method:'POST',headers:{authorization,'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}})},{PRISM_DIRECTORY:directory});
 const {result,error}=await response.json();
 assert.ok(result&&!result.isError,error?.message??result?.content?.[0]?.text);
 return result.structuredContent;
}
try{
 const resolver=await publisherResolver(raw,async()=>{escaped++;throw Error('Public ledger access')});
 const probe=await slotProbe(process.argv[2],dir,origin,raw);
 worker=probe.connection();
 const [chunk]=(await call('prism_encode_uorc_stage',{path:'/genesis-header.json',contentType:'application/json',contentBase64:Buffer.from(JSON.parse(raw).assets['/genesis-header.json'].bodyText).toString('base64'),chunkIndex:0,chunkCount:1,maxChunkBytes:38000})).chunks;
 const envelope=part=>({payloadType:part.payloadType??'application/vnd.in-toto+json',payloadBase64:part.payloadBase64,publicKeyRaw:key,
  signatureBase64:sign(null,Buffer.from(part.dssePaeBase64??part.paeBase64,'base64'),privateKey).toString('base64')});
 const d=envelope(chunk);
 const staged=await call('execute_graphql',{query:'mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',variables:{d}});

 const {artifactUuid}=staged.data.stageReleaseArtifact;
 assert.equal(probe.writes(),1);
 await worker.close();
 worker=probe.connection();
 const gql=async(query,variables)=>(await call('execute_graphql',{query,variables})).data;
 const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}];
 const start=(await gql('{ workspace { version revision } }',{})).workspace;
 const testnet=await call('prism_verify_testnet',{operations});
 const contract=JSON.parse(JSON.parse(raw).assets['/artifacts/prism-workspace-source.json'].bodyText).graph.authoring.verification;
 const signal=structuredClone(contract.signal);for(const k of contract.telemetry)signal.payload[k]=testnet[k];
 const path='/genesis-header.json';
 const listed=[{kind:'chunk',artifactUuid,label:path,path,blake3:chunk.blake3,tagSha256:chunk.tagSha256,emissionReceipt:chunk.emissionReceipt,admissionSealSha256:chunk.admissionSealSha256,
   predicateSha256:createHash('sha256').update(canonical(JSON.parse(Buffer.from(chunk.payloadBase64,'base64')).predicate)).digest('hex')}];
 const {query,variables}=headRequests(raw,pinnedImage);
 const kc=[{tagSha256:chunk.tagSha256,blake3:chunk.blake3}];
 const prepared=(await gql(query,{...variables,kc,rt:[chunk.tagSha256],v:'1.53.0'})).prepareKernelHead;
 const stagedHead=(await gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',{d:envelope(prepared)})).stageReleaseArtifact;
 assert.equal(stagedHead.kind,'kernel-head');
 assert.equal(probe.writes(),2);
 const graph=(await gql('query($targetVersion:String,$expectedRevision:String,$summary:String,$operations:JSON!,$stagedArtifacts:JSON){prepareGraphDeltaStatement(targetVersion:$targetVersion,expectedRevision:$expectedRevision,summary:$summary,operations:$operations,stagedArtifacts:$stagedArtifacts)}',
   {targetVersion:'1.53.0',expectedRevision:start.revision,summary:'Review a staged receipt',operations:[...operations,signal],stagedArtifacts:listed})).prepareGraphDeltaStatement;
 const reply=(await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:envelope(graph)})).submitGraphDelta;
 assert.equal(reply.admitted,true,JSON.stringify(reply));
 const p=reply.candidateUuid;
 const prepare=u=>gql('mutation($p:String!,$u:String!){prepareArtifactCountersignStatement(proposal:$p,artifactUuid:$u)}',{p,u});
 for(const row of listed){
   const prep=(await prepare(row.artifactUuid)).prepareArtifactCountersignStatement;
   assert.equal(prep.proposal,p);
   assert.equal(prep.artifactUuid,row.artifactUuid);
   assert.equal(prep.productionTag,row.tagSha256);
   assert.equal(prep.kind,row.kind);
   const payload=Buffer.from(prep.payloadBase64,'base64');
   assert.deepEqual(JSON.parse(payload).predicate,JSON.parse(Buffer.from(chunk.payloadBase64,'base64')).predicate);
   assert.deepEqual(Buffer.from(prep.paeBase64,'base64'),Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]));
 }
 await worker.close();
 worker=null;
 const bundle=JSON.parse(raw);
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {workspaceLedger,execEffect,createHostEnv,instantiateKernel};');
 const {openStorage}=await import(pathToFileURL(resolve(process.argv[2],'storage.mjs')));
 const db=openStorage(join(dir,'slot.sqlite'),probe.ledgerSha256);
 try{
   const kernel={workspaceLedger:db.service,ledgerId:probe.ledgerSha256};
   const lookup=uuid=>({op:'fetch',method:'GET',url:'https://rekor.sigstore.dev/api/v1/log/entries/'+uuid});
   const get=uuid=>host.workspaceLedger(kernel,lookup(uuid).url,{method:'GET'});
   const missing='3f28651b144fe93c'+'a'.repeat(64);
   assert.equal((await get(missing)).status,404);
   assert.deepEqual(Object.keys(await (await get(artifactUuid)).json()),[artifactUuid]);
   const url=lookup(artifactUuid).url;
   const init={method:'GET',headers:{authorization:'Bearer private',cookie:'private'}};
   let calls=0;
   const service=(rows,status=200,id=probe.ledgerSha256)=>({...kernel,workspaceLedger:{async fetch(request){
     calls++;
     assert.equal(request.url,'https://ledger.invalid/api/v1/log/entries/retrieve');
     assert.equal(request.method,'POST');
     assert.equal(request.redirect,'error');
     assert.equal(request.headers.get('authorization'),null);
     assert.equal(request.headers.get('cookie'),null);
     assert.deepEqual(await request.json(),{entryUUIDs:[artifactUuid]});
     return Response.json(rows,{status,headers:{'x-prism-ledger':id}});
   }}});
   for(const bad of [url+'?other',url+'#other',url+'0',url.slice(0,-1),url.toUpperCase(),url.replace('sigstore.dev','example.org')])
     await assert.rejects(host.workspaceLedger(service([]),bad,init),/Unsupported workspace request/);
   assert.equal(calls,0);
   const valid={[artifactUuid]:{}};
   for(const rows of [null,{},[null],[valid,valid],[{[missing]:{}}],[{...valid,[missing]:{}}],[{[artifactUuid]:[]}],[{[artifactUuid]:null}]])
     await assert.rejects(host.workspaceLedger(service(rows),url,init),/Ledger mismatch/);
   await assert.rejects(host.workspaceLedger(service([valid],200,'bad'),url,init),/Ledger mismatch/);
   await assert.rejects(host.workspaceLedger(service([],503),url,init),/Ledger read failed/);
   assert.equal(calls,10);
   // Resume at the real readHead checkpoint, independently of admission.
   // The synthetic one-part head exercises receipt coverage only.
   const bytes=Buffer.from(bundle.wasmBase64,'base64');
   for(const portable of [false,true]){
     const compiled=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
     for(const [uuid,pinned] of [[missing,true],[stagedHead.artifactUuid,false],[stagedHead.artifactUuid,true]]){
       const env=host.createHostEnv(),inst=await host.instantiateKernel(compiled,env.imports);
       env.attach(inst);
       const memory=new DataView(inst.exports.memory.buffer);
       const write=(address,value)=>memory.setInt32(address,value,true);
       write(1462436,10);
       memory.setUint8(691324,27);
       write(691372,env.alloc(directory));
       write(691356,env.alloc({}));
       write(691376,env.alloc({env:d,khUuid:uuid,pinnedMap:pinned?{[artifactUuid]:true}:{},isPromoClosure:false}));
       let effect=lookup(uuid);
       for(let phase=27;phase<=30;phase++){
         const result=await host.execEffect(effect,null,kernel);
         effect=env.get(inst.exports.edge_step(env.alloc(result)));
         if(effect.op==='respond')break;
         assert.equal(effect.op,'batch');
         assert.equal(memory.getUint8(691324),phase===30?12:phase+1);
       }
       if(uuid===missing||!pinned){
         assert.equal(effect.status,400);
         assert.match(effect.body,/INCOMPLETE_RELEASE_ARTIFACT_CLOSURE/);
         assert.equal(memory.getUint8(691324),uuid===missing?27:29);
       }else{
         assert.equal(effect.ops[0].op,'sha256');
         assert.equal(memory.getUint8(691324),12);
       }
     }
   }
 }finally{await db.close()}

 assert.equal(probe.writes(),3);
 assert.deepEqual(resolver.unknown,[]);
 assert.equal(escaped,0);
 const report={scope:'Disposable signed MCP proposal and separate single-tag kernel checkpoint replay',
   imageSha256:pinnedImage,...probe.evidence,writes:probe.writes(),stored:200,missing:404,escaped,
   transportRefusals:16,prepared:listed[0].path,engines:['native','portable'],
   closure:['covered','missing head refused','unpinned chunk refused'],fullReleaseVerified:false};
 writeFileSync('build/slot-countersign.json',JSON.stringify(report,null,2)+'\n');
 console.log(report);
}finally{
 await worker?.close();
 rmSync(dir,{recursive:true,force:true});
}
