// Store and recover exact signed observations over Prism's private artifact API.
import {putPrivatePart as put,getPrivatePart as get} from './workspace-parts.mjs';
import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {observationFiles,readObservationFiles,rebuildReviewSubject,reviewEvidence} from './evidence-review.mjs';
import {readReviewedEdits} from './workspace-observation.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifestPath='/evidence/index.json',packagePath='/evidence/observations.json';
function partSize(context){
 const source=JSON.parse(context.candidate.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const size=source.graph.handoff.chunkBytes;
 assert.ok(Number.isSafeInteger(size)&&size>0);
 return size;
}
// Only the two evidence bodies differ between the reviewed and final bytes.
export function restoreEvidenceBodies(raw,paths,bodies){
 assert.ok(bodies&&typeof bodies==='object'&&!Array.isArray(bodies),'Expected evidence document bodies');
 assert.deepEqual(Object.keys(bodies).sort(),[...paths].sort(),'Evidence paths differ from the review subject');
 const bundle=JSON.parse(raw);
 for(const path of paths){
   const pending=JSON.parse(bundle.assets[path].bodyText);
   assert.equal(pending.type,'uor.verification-pending.v1');
   assert.equal(typeof bodies[path],'string','Expected exact evidence document text');
   bundle.assets[path].bodyText=bodies[path];
 }
 const final=Buffer.from(JSON.stringify(bundle));
 assert.ok(final.length<8388608,'Final distribution exceeds the size limit');
 return final;
}
function encodeInputs(raw,context,files,final){
 const payload={files:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,v.toString('base64')]))};
 if(final){
   const {assets}=JSON.parse(final),paths=context.identified.reviewSubject.evidence;
   payload.evidenceBodies=Object.fromEntries(paths.map(path=>[path,assets[path].bodyText]));
   assert.ok(restoreEvidenceBodies(raw,paths,payload.evidenceBodies).equals(final),'Attached release differs from the verified bytes');
 }
 return payload;
}
function decodeInputs(raw,context,payload){
 const final=Object.hasOwn(payload,'evidenceBodies')?restoreEvidenceBodies(raw,context.identified.reviewSubject.evidence,payload.evidenceBodies):undefined;
 const files=Object.fromEntries(Object.entries(payload.files).map(([k,v])=>{
   assert.equal(typeof v,'string');
   const bytes=Buffer.from(v,'base64');
   assert.equal(bytes.toString('base64'),v,'Invalid observation file encoding');
   return [k,bytes];
 }));
 return {files,final};
}
async function putReviewPackage(call,context,payload){
 const bytes=Buffer.from(JSON.stringify(payload));
 const draftId='review-'+sha(bytes),limit=partSize(context),count=Math.ceil(bytes.length/limit);
 const records=[];
 // Store the index last so that a returned reference identifies a complete upload.
 for(let i=0;i<count;i++){
   const chunk=bytes.subarray(i*limit,(i+1)*limit);
   records.push(await put(call,{draftId,path:packagePath,chunkIndex:i,chunkCount:count},chunk));
 }
 const index=Buffer.from(JSON.stringify({bytes:bytes.length,records}));
 assert.ok(index.length<=limit,'Review index exceeds the workspace artifact part size');
 const recordUuid=await put(call,{draftId,path:manifestPath,chunkIndex:0,chunkCount:1},index);
 return draftId+'@'+recordUuid;
}
async function getReviewPackage(call,context,reference){
 assert.equal(typeof reference,'string');
 assert.match(reference,/^review-[a-f0-9]{64}@[a-f0-9]{64,128}$/,'Wrong kind of evidence reference');
 const [draftId,recordUuid]=reference.split('@'),limit=partSize(context);
 const index=JSON.parse(await get(call,{draftId,recordUuid,path:manifestPath,chunkIndex:0,chunkCount:1},limit));
 assert.ok(Number.isSafeInteger(index.bytes)&&index.bytes>0);
 assert.ok(Array.isArray(index.records)&&index.records.length===Math.ceil(index.bytes/limit));
 const parts=[];
 for(const [i,id] of index.records.entries()){
   const part=await get(call,{draftId,path:packagePath,recordUuid:id,chunkIndex:i,chunkCount:index.records.length},limit);
   assert.equal(part.length,Math.min(limit,index.bytes-i*limit));parts.push(part);
 }
 const bytes=Buffer.concat(parts);
 assert.equal('review-'+sha(bytes),draftId,'Recovered evidence package differs from its reference');
 return JSON.parse(bytes);
}
// A runner deposits a checked observation set. Signing and later recovery can
// use its immutable reference without copying its reports into a second package.
function observationPaths(context,attached){
 const paths=Object.fromEntries(Object.entries(observationFiles).map(([name,file])=>[name,'/evidence/'+file]));
 if(attached)for(const path of context.identified.reviewSubject.evidence)paths[path]=path;
 return paths;
}
export async function saveWorkspaceObservations(call,context,raw,files,final){
 const prepared=await reviewEvidence(context,raw,files,final);
 const contents={...files},paths=observationPaths(context,!!final),limit=partSize(context);
 if(final){
   const {assets}=JSON.parse(final);
   for(const path of context.identified.reviewSubject.evidence)contents[path]=Buffer.from(assets[path].bodyText);
 }
 const inventory=Object.entries(paths).map(([name,path])=>{
   const bytes=contents[name];
   return {name,path,bytes:bytes.length,sha256:sha(bytes),chunkCount:Math.ceil(bytes.length/limit)};
 });
 const header={type:'prism.release.observations.v1',bundleSha256:sha(raw),
   reviewSubjectBlake3:prepared.reviewSubjectBlake3,scope:prepared.scope,files:inventory};
 const draftId='observations-'+sha(Buffer.from(JSON.stringify(header)));
 const records=[];
 for(const {name,path,chunkCount} of inventory){
   const ids=[];
   for(let i=0;i<chunkCount;i++)ids.push(await put(call,{draftId,path,chunkIndex:i,chunkCount},
     contents[name].subarray(i*limit,(i+1)*limit)));
   records.push(ids);
 }
 const index=Buffer.from(JSON.stringify({header,records}));
 assert.ok(index.length<=limit,'Observation index exceeds the artifact part size');
 const recordUuid=await put(call,{draftId,path:manifestPath,chunkIndex:0,chunkCount:1},index);
 return {reference:draftId+'@'+recordUuid,index:{action:'get_artifact',draftId,path:manifestPath,chunkIndex:0,recordUuid},prepared};
}
export async function readWorkspaceObservations(call,context,raw,reference){
 assert.match(reference,/^observations-[a-f0-9]{64}@[a-f0-9]{64,128}$/);
 const [draftId,recordUuid]=reference.split('@'),limit=partSize(context);
 const {header,records}=JSON.parse(await get(call,{draftId,path:manifestPath,chunkIndex:0,chunkCount:1,recordUuid},limit));
 assert.equal('observations-'+sha(Buffer.from(JSON.stringify(header))),draftId,'Observation inventory differs from its reference');
 assert.equal(header.type,'prism.release.observations.v1');
 assert.equal(header.bundleSha256,sha(raw),'Observations belong to another revision');
 assert.equal(header.reviewSubjectBlake3,context.identified.reviewSubjectBlake3);
 assert.ok(['detached-observations','attached-evidence'].includes(header.scope));
 const attached=header.scope==='attached-evidence',paths=observationPaths(context,attached);
 assert.deepEqual(header.files.map(({name,path})=>[name,path]),Object.entries(paths));
 assert.ok(Array.isArray(records)&&records.length===header.files.length);
 const files={},bodies={};
 for(const [n,{name,path,bytes,sha256,chunkCount}] of header.files.entries()){
   assert.ok(Number.isSafeInteger(bytes)&&bytes>0);
   assert.ok(Array.isArray(records[n])&&records[n].length===chunkCount&&chunkCount===Math.ceil(bytes/limit));
   const parts=[];
   for(const [i,id] of records[n].entries()){
     const part=await get(call,{draftId,path,chunkIndex:i,chunkCount,recordUuid:id},limit);
     assert.equal(part.length,Math.min(limit,bytes-i*limit));parts.push(part);
   }
   const content=Buffer.concat(parts);assert.equal(sha(content),sha256,'Observation file digest differs');
   if(Object.hasOwn(observationFiles,name))files[name]=content;
   else{
     const body=content.toString('utf8');assert.ok(Buffer.from(body).equals(content),'Invalid evidence document text');
     bodies[path]=body;
   }
 }
 const final=attached?restoreEvidenceBodies(raw,context.identified.reviewSubject.evidence,bodies):undefined;
 return {files,final};
}
export async function saveReferencedReview(call,context,raw,observations,envelope,publicKey){
 const {files,final}=await readWorkspaceObservations(call,context,raw,observations);
 const verified=await reviewEvidence(context,raw,files,final,{envelope,publicKey});
 const reference=await putReviewPackage(call,context,{observations,envelope});
 return {reference,verified};
}
export async function saveWorkspaceEvidence(call,context,raw,files,envelope,publicKey,final){
 const verified=await reviewEvidence(context,raw,files,final,{envelope,publicKey});
 const {files:encoded,...attachment}=encodeInputs(raw,context,files,final);
 const reference=await putReviewPackage(call,context,{envelope,files:encoded,...attachment});
 return {reference,verified};
}
export async function openWorkspaceEvidence(call,context,raw,reference,publicKey){
 const payload=await getReviewPackage(call,context,reference);
 let inputs;
 if(Object.hasOwn(payload,'observations')){
   assert.deepEqual(Object.keys(payload).sort(),['envelope','observations']);
   inputs=await readWorkspaceObservations(call,context,raw,payload.observations);
 }else inputs=decodeInputs(raw,context,payload);
 return reviewEvidence(context,raw,inputs.files,inputs.final,{envelope:payload.envelope,publicKey});
}
export async function withWorkspaceSession(url,token,draftKey,networkFetch,operation){
 const client=new Client({name:'prism-independent-evidence',version:'1.0.0'});
 const transport=new StreamableHTTPClientTransport(url,{requestInit:{headers:{authorization:'Bearer '+token,'x-uor-draft-key':draftKey}},
   fetch:(input,init)=>{
     assert.equal(new URL(input instanceof Request?input.url:input).origin,url.origin);
     return networkFetch(input,{...init,redirect:'error'});
   }});
 try{
   await client.connect(transport);
   const invoke=name=>async args=>{
     // A full distribution rebuild or portable Testnet run may outlast the
     // SDK minute. Keep the same upper bound as reviewerConnection.
     const compile=name==='prism_compile'||args.action==='run_testnet';
     const r=await client.callTool({name,arguments:args},undefined,compile?{timeout:300000}:undefined);
     assert.ok(!r.isError,r.structuredContent?.code??name+' request failed');return r.structuredContent;
   };
   return await operation(invoke('prism_workspace_draft'),invoke('prism_compile'));
 }finally{await client.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [action,base,candidate,publicPem,...args]=process.argv.slice(2);
 assert.ok(['save','open'].includes(action)&&publicPem,
  'Usage: workspace-evidence.mjs save|open BASE CANDIDATE TRUSTED_PUBLIC_PEM [--edits FILE]... DIRECTORY ENVELOPE [--final FILE] | REFERENCE');
 const edits=readReviewedEdits(args);
 let final;
 if(action==='save'&&args.length===4){assert.equal(args[2],'--final');final=readFileSync(args[3]);args.splice(2);}
 assert.equal(args.length,action==='save'?2:1);
 const pem=readFileSync(publicPem,'utf8');assert.ok(pem.startsWith('-----BEGIN PUBLIC KEY-----'));
 const publicKey=createPublicKey(pem),raw=readFileSync(candidate);
 const networkFetch=globalThis.fetch.bind(globalThis);
 const context=await rebuildReviewSubject(readFileSync(base),readFileSync('build/factor-seed.json'),edits,raw);
 const url=new URL(process.env.PRISM_MCP_URL??'https://prism.uor.foundation/mcp');
 assert.equal(url.protocol,'https:');assert.ok(!url.username&&!url.password);
 const token=process.env.PRISM_ACCESS_TOKEN,draftKey=process.env.PRISM_DRAFT_KEY;
 assert.ok(token&&draftKey,'An authenticated Prism session and private draft key are required');
 const report=await withWorkspaceSession(url,token,draftKey,networkFetch,call=>
  action==='open'?openWorkspaceEvidence(call,context,raw,args[0],publicKey):
    saveWorkspaceEvidence(call,context,raw,readObservationFiles(args[0]),JSON.parse(readFileSync(args[1])),publicKey,final));
 console.log(JSON.stringify(report,null,2));
}
