// Disposable publisher-issued contributor, signed statement and read-only
// simulated ledger. No live request or stored identity is used.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {fixtureDirectory,loadHost,boot} from './runtime.mjs';

const id=x=>createHash('sha256').update(x).digest('hex'),uuid=x=>'3f28651b144fe93c'+id(x);
const scope='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#';
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const paths=['/kernel/uor-kernel-bundle.json','/artifacts/runtime-capabilities.json','kernel-head.json'];
export const plan=paths.map((path,i)=>({
 kind:i===2?'kernel-head':'chunk',path,artifactUuid:uuid(path),blake3:digest(path),
 tagSha256:id(scope+(i===2?'uor-edge-kernel-head-v1':'uorc-chunk-v1:'+digest(path)))}));
const encode=s=>Buffer.from(s).toString('base64');
const media='application/vnd.in-toto+json';
const keys=generateKeyPairSync('ed25519');
const keyid=keys.publicKey.export({format:'jwk'}).x;
const publicKey=encode(keys.publicKey.export({format:'pem',type:'spki'}));
const certificate={subject:'uor://reviewer',role:'contributor',publicKey:{raw:keyid}};
const predicate={type:'uor.graph.delta-candidate.v1',namespace:'uor://uor/containers',expectedRevision:id('parent'),candidateRevision:id('child'),
 releaseKappa:digest('release'),targetVersion:'1.52.0',operations:[{op:'upsert_concern'}],stagedArtifacts:plan};
export function record(change=()=>{}){
 const statement={_type:'https://in-toto.io/Statement/v1',predicateType:'https://uor.foundation/predicates/release-candidate/v1',predicate:structuredClone(predicate)};
 change(statement);
 const raw=JSON.stringify(statement),payload=encode(raw),candidateUuid=uuid(raw);
 const framed=Buffer.from('DSSEv1 28 '+media+' '+Buffer.byteLength(raw)+' '+raw);
 const signature=sign(null,framed,keys.privateKey).toString('base64');
 const envelope={payloadType:media,payload:encode(payload),signatures:[{keyid,sig:encode(signature),publicKey}]};
 const hash={algorithm:'sha256',value:id(raw)};
 const body=encode(JSON.stringify({kind:'intoto',apiVersion:'0.0.2',spec:{content:{envelope,hash,payloadHash:hash}}}));
 const ledger=[{[candidateUuid]:{attestation:{data:payload},body,logIndex:4456000301}}];
 const directory={issuedCertificates:fixtureDirectory(certificate).issuedCertificates};
 const responses=[directory,ledger].map(row=>({ok:true,status:200,bodyText:JSON.stringify(row)}));
 const effect={op:'ed25519_verify',publicKeyRaw:keyid,signatureBase64:signature,dataBase64:encode(framed)};
 return {request:{candidateUuid},ledger,directory,results:{results:responses},proof:{ledger:statement.predicate.stagedArtifacts,effect}};
}
export async function exerciseClosure(){
 const doc=JSON.parse(fs.readFileSync('build/bundle.json'));
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'test');
 const saved=globalThis.fetch;
 try{
   for(const portable of [false,true]){
     const call=await boot(host,decoded.wasmBytes,decoded.assets,portable,fixtureDirectory(certificate));
     const verify=async(row,caller,expected)=>{
       const reads=[];
       globalThis.fetch=async (url,options)=>{
         assert.equal(String(url),'https://rekor.sigstore.dev/api/v1/log/entries/retrieve');assert.equal(options.method,'POST');
         reads.push(JSON.parse(options.body));
         return new Response(JSON.stringify(row.ledger),{status:200,headers:{'content-type':'application/json'}});
       };
       const result=await call({...row.request,stagedArtifacts:caller},'prism_verify_countersign_closure');
       assert.deepEqual(reads,[{entryUUIDs:[row.request.candidateUuid]}]);
       const answer=result.structuredContent;
       assert.equal(answer?.verified,expected,JSON.stringify(answer));
       assert.equal(answer.allClosed,expected);
       return answer;
     };
     const item=record();
     await verify(item,undefined,true);
     await verify(item,plan.toReversed(),true);
     await verify(item,[plan[0],plan[0],plan[2]],false);
     await verify(item,[plan[0],{...plan[1],path:'/other'},plan[2]],false);
     await verify({...item,request:{candidateUuid:uuid('other')}},plan,false);
     await verify({...item,ledger:[...item.ledger,...item.ledger]},plan,false);
     await verify(record(s=>s.predicate.namespace='uor://other'),undefined,false);
     await verify(record(s=>s.predicate.stagedArtifacts.splice(0,1)),undefined,false);
     const invalid=structuredClone(item),entry=invalid.ledger[0][invalid.request.candidateUuid];
     const body=JSON.parse(Buffer.from(entry.body,'base64'));
     body.spec.content.envelope.signatures[0].sig=encode(encode(Buffer.alloc(64)));
     entry.body=encode(JSON.stringify(body));
     const rejected=await verify(invalid,plan,false);
     assert.equal(rejected.candidateBound,false);
   }
 }finally{globalThis.fetch=saved}
 console.log('Signed candidate readback verified on both engines with seven refusal cases each.');
}
export function proofCases(functions,contracts){
 const expected={};
 const add=(name,input,check)=>{
   const i=functions.findIndex(f=>f.service==='release.'+name);
   assert.ok(i>0);
   (contracts[i]??=[]).push(input);(expected[i]??=[]).push(check);
 };
 const {proof,request,results,ledger}=record(),candidate=request.candidateUuid;
 const exact=want=>value=>assert.deepEqual(value,want);
 const flags=(bound,ok)=>answer=>{
   assert.equal(answer.candidateBound,bound);assert.equal(answer.allClosed,ok);assert.equal(answer.verified,ok);
   assert.equal(answer.admissionKernelVersion,'7.9.0');
 };
 const refusal=answer=>{assert.ok(!answer)};
 add('readCandidate',[request],exact({op:'batch',ops:[{op:'fetch_cid',path:'/proposals.json'},{op:'fetch',method:'POST',
    url:'https://rekor.sigstore.dev/api/v1/log/entries/retrieve',headers:{'content-type':'application/json'},body:JSON.stringify({entryUUIDs:[candidate]})}]}));
 for(const candidateUuid of ['',null,1,{},'a'.repeat(63),candidate.toUpperCase(),candidate+'x']){
   add('readCandidate',[{candidateUuid}],exact({op:'batch',ops:[]}));
 }
 add('candidateProof',[results,request],exact(proof));
 for(const change of [r=>r.results.pop(),r=>r.results[0].ok=false,r=>r.results[1].ok=1,r=>r.results[0].status=503,r=>r.results[1].status=404,r=>r.results[0].bodyText='{}',
   r=>r.results[1].bodyText='[]',r=>r.results[1].bodyText=JSON.stringify([...ledger,...ledger]),r=>r.results[1].bodyText='invalid']){
   const copy=structuredClone(results);change(copy);
   add('candidateProof',[copy,request],refusal);
 }
 add('candidateProof',[results,{candidateUuid:uuid('other')}],refusal);
 add('proofEffect',[proof],exact(proof.effect));
 add('proofEffect',[{}],refusal);
 for(const [ok,accepted] of [[true,true],[false,false],[1,false],['true',false],[null,false]]){
   add('artifactVerdict',[{ok},proof,request],value=>{
     assert.equal(value.status,200);
     const result=JSON.parse(value.body).result;
     assert.deepEqual(JSON.parse(result.content[0].text),result.structuredContent);
     flags(accepted,accepted)(result.structuredContent);
   });
 }
 for(const supplied of [null,plan,plan.toReversed(),plan.map(({artifactUuid})=>({artifactUuid}))]){
   add('checkArtifacts',[plan,supplied,candidate],flags(true,true));
 }
 for(const supplied of [{},[],[...plan,plan[0]],[plan[2],plan[0],plan[0]],plan.map(x=>({...x,tagSha256:id('changed')}))]){
   add('checkArtifacts',[plan,supplied,candidate],flags(true,false));
 }
 for(const entries of [[],[...plan,plan[0]],plan.slice(1),plan.slice(0,2),[plan[0],plan[2]],[{...plan[0],artifactUuid:'other'}],
    [{...plan[0],kind:'none'}],plan.map(x=>({...x,blake3:digest('other')})),plan.map(x=>({...x,tagSha256:id('other')}))]){
   add('checkArtifacts',[entries,null,candidate],flags(true,false));
 }
 add('checkArtifacts',[null,plan,candidate],flags(false,false));
 add('checkArtifacts',[plan,null,'nonexistent'],flags(false,false));
 return expected;
}
