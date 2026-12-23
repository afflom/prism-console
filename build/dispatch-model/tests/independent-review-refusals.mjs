// Present altered or foreign inputs to the reviewer's own functions. Each case
// starts from a reference that opens correctly and changes one thing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createPublicKey} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {assemblerSha256} from '../verifier/portable-assembler.mjs';
import {putPrivatePart} from '../verifier/workspace-parts.mjs';
import {installation,load,manager,name,newKey,readerPackage,replay,reviewerSubject,root,signWith,store,trustedReviewer,worker} from './independent-review-session.mjs';
import {capturedPosts} from './fixtures.mjs';

// Change only the selected reviewer in a private copy, regardless of directory order.
export function withRevokedReviewer(directory,subject){
 const copy=structuredClone(directory);
 const rows=copy.issuedCertificates.filter(({certificate})=>certificate.subject===subject);
 assert.equal(rows.length,1,'Expected one reviewer certificate');
 rows[0].certificate.revoked=true;
 return copy;
}

export async function exerciseRefusals(group,{session,root,manager,reviewerSubject,name,seed,active,openChild,
 evidence,lineage,writes,originArgs}){
 assert.ok(['build','distribution','assembler','evidence'].includes(group));
// Load the functions from the same package that the reviewer process runs.
const reader=readerPackage(),packaged=file=>import(pathToFileURL(join(reader.pkg,'verifier',file+'.mjs')));
const {selectedRevision}=await packaged('testnet-review'),{assemblerArchive,openWorkspaceAssembler}=await packaged('workspace-assembler');
const {openWorkspaceEvidence,readWorkspaceObservations,saveReferencedReview}=await packaged('workspace-evidence');
const {openCompilerLineage}=await packaged('workspace-lineage'),{withPrivateAssembler}=await packaged('wat');
const {reviewDeliveredComponent,reviewWorkspaceRevision}=await packaged('workspace-revision');
const {owner,other,reviewer,directory}=session,cases=[];
const key=raw=>createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:raw}});
if(originArgs){
 const origin=await packaged('origin-installation');
 origin.trustOriginInstallation(...origin.readOriginArguments(originArgs));
}
const expectedSource=seed.manifest.sourceBlake3;
async function refuse(kind,label,work,expected){
 const before=writes();let message;
 await assert.rejects(async()=>work(),error=>{message=String(error.message||error.code||error.cause?.code||error.name).split('\n')[0];return true},label);
 assert.match(message,expected,label+': '+message);
 cases.push({kind,case:label,reason:message,ledgerWrites:writes()-before});
}
// Change one reply on its way to the reviewer.
const altered=(call,match,change)=>async args=>{const value=await call(args);return match(args)?change(structuredClone(value)):value};
const flip=encoded=>{const bytes=Buffer.from(encoded,'base64');bytes[bytes.length>>1]^=1;return bytes.toString('base64')};
const flipPart=value=>({...value,contentBase64:flip(value.contentBase64)});
// Rebuilds of the same input repeat. Keep the reply as text and parse it again.
const remembered=call=>{const replies=new Map();return async args=>{const id=JSON.stringify(args);
 if(!replies.has(id))replies.set(id,JSON.stringify(await call(args)));return JSON.parse(replies.get(id))}};
const as=(who,work)=>active.session(who,work),open=reference=>draft=>draft({action:'open_revision',expectedSource,reference});

// References are not credentials. The owner's delegate reads each one first.
const unavailable=/REVISION_UNAVAILABLE|DRAFT_NOT_FOUND|ARTIFACT_CHUNK_NOT_FOUND/;
async function otherAccount(kind,draft,read){
 await read(draft);
 await refuse('another account','other account opens the '+kind,()=>as(other,read),unavailable);
 await refuse('another account','other account with the owner draft key opens the '+kind,()=>as({...other,draftKey:owner.draftKey},read),unavailable);
}

const groups={
 async build(){
   await as(reviewer,(draft,call)=>withPrivateAssembler(draft,session.assembler,async()=>{
     const compile=remembered(call),revision=await reviewWorkspaceRevision(draft,compile,root,session.first);
     await reviewDeliveredComponent(compile,revision);
     await refuse('changed input','altered component',()=>reviewDeliveredComponent(altered(compile,()=>true,v=>({...v,componentBase64:flip(v.componentBase64)})),revision),/Component bytes differ/);
     await refuse('changed input','lineage for another installation',()=>openCompilerLineage(draft,root,lineage,Buffer.from(JSON.stringify(seed))),/different active installation/);
     await refuse('changed input','lineage from another root',()=>openCompilerLineage(draft,manager,lineage,revision.raw),/strictly equal/);
     await otherAccount('lineage',draft,call=>openCompilerLineage(call,root,lineage,revision.raw));
   }));
 },
 async distribution(){
   await as(reviewer,(draft,call)=>withPrivateAssembler(draft,session.assembler,async()=>{
     const compile=remembered(call);
     await refuse('changed input','another trusted root',()=>reviewWorkspaceRevision(draft,compile,manager,session.first),/differs from reviewer pin/);
     await refuse('changed input','altered checkpoint operation',()=>reviewWorkspaceRevision(altered(draft,a=>a.action==='open_revision',v=>{v.checkpoint.operations[Math.min(1,v.checkpoint.operations.length-1)].value=1;return v}),compile,root,session.first),/Checkpoint bytes differ/);
     await refuse('changed input','altered served asset',()=>reviewWorkspaceRevision(draft,altered(compile,a=>a.context.checkpoint,v=>{v.bundle.assets['/brand-theme.css'].bodyText+=' ';return v}),root,session.first),/Independent distribution differs/);
   }));
 },
 async assembler(){
   await as(reviewer,async draft=>{
     await openWorkspaceAssembler(draft,session.assembler);
     await refuse('substituted assembler','part altered in transit',()=>openWorkspaceAssembler(altered(draft,a=>a.path===assemblerArchive.path&&a.chunkIndex===40,flipPart),session.assembler),/Z_DATA_ERROR|Unrecognized independent assembler/);
     await refuse('substituted assembler','reference of another kind',()=>openWorkspaceAssembler(draft,session.first),/Unexpected frozen assembler reference/);
   });
   // A complete, sealed archive that holds a different module.
   const {draftId,path,indexPath,partBytes}=assemblerArchive,wasm=gunzipSync(fs.readFileSync('verifier/toolchain/wasm-tools.wasm.gz'));
   wasm[wasm.length-1]^=1;
   const packed=gzipSync(wasm),count=Math.ceil(packed.length/partBytes);
   const archive=await as(owner,async draft=>{
     const parts=[];
     for(let i=0;i<count;i++)parts.push(await putPrivatePart(draft,{draftId,path,chunkIndex:i,chunkCount:count,contentType:'application/gzip'},packed.subarray(i*partBytes,(i+1)*partBytes)));
     const index=wasmSha256=>putPrivatePart(draft,{draftId,path:indexPath,chunkIndex:0,chunkCount:1},Buffer.from(JSON.stringify({type:'prism.review.assembler.v1',wasmSha256,compressedBytes:packed.length,parts})));
     return {claimed:draftId+'@'+await index(assemblerSha256),declared:draftId+'@'+await index('0'.repeat(64))};
   });
   await as(reviewer,async draft=>{
     await refuse('substituted assembler','sealed archive of another module',()=>openWorkspaceAssembler(draft,archive.claimed),/Unrecognized independent assembler/);
     await refuse('substituted assembler','archive that declares another digest',()=>openWorkspaceAssembler(draft,archive.declared),/Invalid frozen assembler index/);
   });
   // The owner restarts the Testnet after the reviewer recorded its head.
   const child=await openChild(),list=draft=>draft({action:'list',kind:'testnet-instances'});
   await child.session(reviewer,async draft=>selectedRevision(await list(draft),name,session.head,'Running'));
   await child.session(owner,async draft=>{let head=session.head;
     for(const event of ['stop','start'])head=(await draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',draftId:name,expectedRevision:head,operations:[{event}]})).rekorUuid});
   await child.session(reviewer,async draft=>{const registry=await list(draft);
     await refuse('changed input','Testnet head moved',()=>selectedRevision(registry,name,session.head,'Running'),/changed since selection/)});
 },
 async evidence(){
   const trusted=key(trustedReviewer(directory,reviewerSubject)),stranger=newKey(),{envelope}=evidence;
   await as(reviewer,(draft,compile)=>withPrivateAssembler(draft,session.assembler,async()=>{
     const {context,raw}=await reviewWorkspaceRevision(draft,compile,root,session.first);
     const reopen=(call=draft,pin=trusted,reference=evidence.review)=>openWorkspaceEvidence(call,context,raw,reference,pin);
     const save=(change,pin=trusted)=>saveReferencedReview(draft,context,raw,evidence.observations,{...envelope,...change},pin);
     assert.equal((await reopen()).signatureVerified,true);
     for(const file of ['standards','capability','issuer','passkey'])await refuse('changed input','altered '+file+' report',
       ()=>reopen(altered(draft,a=>a.path==='/evidence/'+file+'-report.json'&&a.chunkIndex===0,flipPart)),/Observation file digest differs/);
     await refuse('changed input','altered rebuild provenance',()=>reopen(altered(draft,a=>a.path==='/evidence/reproduction-provenance.json',flipPart)),/Observation file digest differs/);
     await refuse('changed input','altered signed review',()=>reopen(altered(draft,a=>a.path==='/evidence/observations.json',flipPart)),/evidence package differs/);
     await refuse('changed input','another distribution',()=>readWorkspaceObservations(draft,context,Buffer.from('{}'),evidence.observations),/another revision/);
     await refuse('changed input','altered signed statement',()=>save({payloadBase64:flip(envelope.payloadBase64)}),/differs from the supplied artifacts/);
     const signed=signWith(stranger,Buffer.concat([Buffer.from('DSSEv1 '+envelope.payloadType.length+' '+envelope.payloadType+' '+Buffer.from(envelope.payloadBase64,'base64').length+' '),Buffer.from(envelope.payloadBase64,'base64')])).toString('base64');
     const theirs={publicKeyRaw:stranger.x,signatureBase64:signed};
     await refuse('untrusted signer','valid signature from an unlisted key',()=>save(theirs),/Reviewer differs from trusted key/);
     await refuse('untrusted signer','unlisted signature under the reviewer name',()=>save({signatureBase64:signed}),/Invalid review signature/);
     await refuse('untrusted signer','saved review opened with another pin',()=>reopen(draft,key(stranger.x)),/Reviewer differs from trusted key/);
     await refuse('untrusted signer','review signed by the delegated access key',()=>save({publicKeyRaw:reviewer.key.x}),/Reviewer differs from trusted key/);
     const revoked=withRevokedReviewer(directory,reviewerSubject);
     await refuse('untrusted signer','revoked reviewer certificate',async()=>trustedReviewer(revoked,reviewerSubject),/revoked/);
     const readers={revision:open(session.first),assembler:call=>openWorkspaceAssembler(call,session.assembler),
       observations:call=>readWorkspaceObservations(call,context,raw,evidence.observations),'signed review':call=>reopen(call)};
     for(const [kind,read] of Object.entries(readers))await otherAccount(kind,draft,read);
     await as(other,open(session.foreign));
     await refuse('another account','reviewer opens a revision of the other account',()=>open(session.foreign)(draft),unavailable);
     await refuse('another account','reviewer without the owner draft key',()=>as({...reviewer,draftKey:other.draftKey},open(session.first)),unavailable);
   }));
 }
};
try{await groups[group]()}finally{reader.close()}
assert.ok(cases.every(c=>c.ledgerWrites===0),'A refused action wrote to the ledger');
return cases;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const group=process.argv[2];
 const session=load('session'),evidence=load('evidence-session'),{lineage,posts}=load('lineage-session');
 for(const list of [session.posts,evidence.posts,posts])await replay(list);
 const seed=installation(root);
 const cases=await exerciseRefusals(group,{session,root,manager,reviewerSubject,name,seed,evidence,lineage,
  active:await worker(seed,session.directory),openChild:()=>worker(installation(manager),session.directory),
  writes:()=>capturedPosts.length});
 store('refusals-'+group,cases);
for(const row of cases)console.log(row.kind+' | '+row.case+' | '+row.reason+' | '+row.ledgerWrites);
}
