// Prepare an unsigned operation, or verify an independently read queue.
// There are no sender, signer, approval or deployment callbacks.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {compareStable,prepareStable,reviewCompactQueue,reviewQueue,parentStatements} from './stable-release.mjs';
import {prepareDetachedGroups} from './detached-preparation.mjs';
import {selectServingBytes} from './serving-gate.mjs';
import {inspectDetached,parentSignal,reviewDetached} from './detached-review.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const release=root=>import(pathToFileURL(resolve(root,'verifier/release-evidence-handoff.mjs')));
export function concernFor(raw,review){
 const {assets,manifest}=JSON.parse(raw);
 const source=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
 assert.equal(source.version,'1.52.0');
 assert.equal(review.finalBundleSha256,sha(raw));
 return {op:'upsert_concern',prism:'console-ui',payload:{id:'minor-v1520-contributor-runtime',
   pattern:'pat.pure-kappa-in-prism-synthesis',
   description:'Review the independently rebuilt Prism contributor runtime and attached conformance evidence.',
   parentRevision:source.parentRevision,targetVersion:source.version,
   kernelVersion:manifest.admissionKernelVersion,kernelSha256:manifest.sha256,
   bundleSha256:sha(raw),bundleBytes:raw.length,bundleBlake3:'blake3:'+Buffer.from(blake3(raw)).toString('hex'),
   reviewSubjectBlake3:review.reviewSubjectBlake3}};
}
export function parentSnapshot(live,rollback){
 assert.ok(Buffer.isBuffer(rollback)&&rollback.length>0,'Missing rollback bytes');
 assert.equal(live?.version,'1.51.0','Parent snapshot must be 1.51.0');
 assert.equal(live.bundleSha256,sha(rollback),'Rollback digest differs from live parent');
 const snapshot={type:'prism.stable.pre-activation-parent.v1',
   live:{version:live.version,revision:live.revision,bundleSha256:live.bundleSha256,kernelSha256:live.kernelSha256,directory:live.directory},
   rollbackSha256:sha(rollback)};
 const bytes=Buffer.from(canonical(snapshot));
 return {snapshot,bytes,sha256:sha(bytes)};
}
export function openParentSnapshot(retained,parentPin){
 assert.match(String(parentPin),/^[a-f0-9]{64}$/,'Missing pre-activation parent pin');
 const {snapshotBytes,rollback}=retained??{};
 assert.ok(Buffer.isBuffer(snapshotBytes)&&sha(snapshotBytes)===parentPin,'Pre-activation parent snapshot digest mismatch');
 const snapshot=JSON.parse(snapshotBytes);
 assert.ok(Buffer.from(canonical(snapshot)).equals(snapshotBytes),'Pre-activation parent snapshot is not canonical');
 assert.equal(snapshot.type,'prism.stable.pre-activation-parent.v1','Unexpected parent snapshot type');
 const {live,rollbackSha256}=snapshot;
 assert.equal(live?.version,'1.51.0','Parent snapshot must be 1.51.0');
 assert.ok(Buffer.isBuffer(rollback)&&rollback.length>0,'Missing rollback bytes');
 assert.equal(sha(rollback),rollbackSha256,'Rollback digest differs from snapshot');
 assert.equal(live.bundleSha256,rollbackSha256,'Rollback digest differs from live parent');
 assert.ok(parentSnapshot(live,rollback).bytes.equals(snapshotBytes),'Unexpected parent snapshot fields');
 return {live,rollback};
}
async function verifiedInputs(config,pin){
 const {verifiedRelease}=await release(config.releaseRoot);
 const {raw,review,directory}=await verifiedRelease(config.reviewInputs,pin,config.sealed,config.envelope);
 const digest=sha(raw);
 // The archived receiver replay runs in a separate process with an
 // ephemeral directory and fixture ledger. Its signatures never enter
 // the real inventory. The child checks the exact sealed digest again.
 execFileSync(process.execPath,[resolve(import.meta.dirname,'../tests/parent-readback.mjs'),
   resolve(config.bridge),'--selected',resolve(config.sealed,'final.json'),digest,'--require-complete'],
   {cwd:resolve(import.meta.dirname,'..'),env:{},stdio:['ignore','ignore','pipe']});
 return {raw,review,directory};
}
export async function replayPrepared({raw,review,directory,config,parent}){
 const digest=sha(raw);
 const rehearsal=await config.readRehearsal(digest);
 const receipts=await config.readReceipts(digest);
 const operations=[concernFor(raw,review)];
 if(config.form==='detached')operations.push(parentSignal(raw,await config.readParentWitness(digest,operations)));
 const {live,rollback}=parent??await config.readParent();
 assert.deepEqual(live.directory,directory,'Publisher directory changed');
 const snapshot=parentSnapshot(live,rollback);
 const request=prepareStable({receiver:'1.51.0',form:config.form,raw,receipts,directory,review,rehearsal,live,rollback,operations,
   summary:'Review Prism 1.52.0 contributor runtime '+digest});
 return {request,raw,directory,receipts,parent:snapshot};
}
export async function prepare(config,pin){
 const inputs=await verifiedInputs(config,pin);
 return (await replayPrepared({...inputs,config})).request;
}
async function detachedRecords(request,transport,config){
 if(!request.form)return;
 assert.ok(transport,'Detached release requires its signed index');
 return {companions:await config.readCompanions(),active:await config.readActive(),resolverKeys:new Set(config.resolverKeys)};
}
async function reviewSelected({raw,request,directory,queue,transport,config,activated,detached}){
 const required=config.requiredApprovals;
 if(!request.form)return transport!==undefined
   ?reviewCompactQueue(raw,request,directory,transport,queue,required)
   :reviewQueue(request,directory,queue,required);
 const {companions,active,resolverKeys}=detached??await detachedRecords(request,transport,config);
 const input={raw,request,directory,transport,queue,companions,active,resolverKeys};
 if(!activated&&queue.status==='ready_to_sign')return inspectDetached({...input,submissionUuid:await config.readSubmission()});
 return reviewDetached({...input,head:activated||active.has(request.stagedArtifacts[0].artifactUuid)},required);
}
export async function comparePrepared({raw,review,directory,config,requestBytes,parentPin}){
 assert.match(String(parentPin),/^[a-f0-9]{64}$/,'Missing pre-activation parent pin');
 assert.equal(typeof config.readRetainedParent,'function','Missing readRetainedParent');
 const retained=openParentSnapshot(await config.readRetainedParent(parentPin),parentPin);
 const {request,receipts}=await replayPrepared({raw,review,directory,config,parent:retained});
 assert.equal(request.receiver,'1.51.0');
 assert.ok(Buffer.from(canonical(request)).equals(requestBytes),'Unsigned request changed');
 const queue=await config.readQueue();
 const transport=typeof config.readCompactTransport==='function'?await config.readCompactTransport(sha(raw),request):undefined;
 const detached=await detachedRecords(request,transport,config);
 const release=await reviewSelected({raw,request,directory,queue,transport,config,activated:true,detached});
 assert.equal(release.receiver,'1.51.0');
 const gateReview={request,candidateUuid:queue.candidateUuid,bundleSha256:sha(raw)};
 const archiveRoute={mode:'archive',archiveSha256:retained.live.bundleSha256};
 assert.ok(selectServingBytes({route:archiveRoute,review:gateReview,directory,required:config.requiredApprovals,transport},retained.rollback,raw,queue).equals(retained.rollback),
   'Pinned archive route did not preserve recovery bytes');
 const compactInventorySha256=transport!==undefined?sha(transport.bytes):undefined;
 const reviewedRoute={
   mode:'reviewed',
   archiveSha256:retained.live.bundleSha256,
   candidateUuid:queue.candidateUuid,
   parentRevision:request.expectedRevision,
   version:request.targetVersion,
   revision:release.candidateRevision,
   releaseKappa:release.releaseKappa,
   inventorySha256:release.inventorySha256,
   receiver:release.receiver,
   ...(compactInventorySha256!==undefined?{compactInventorySha256}:{}),
 };
 assert.ok(selectServingBytes({route:reviewedRoute,review:gateReview,directory,required:config.requiredApprovals,transport,detached},retained.rollback,raw,queue).equals(raw),
   'Reviewed serving gate did not select candidate bytes');
 assert.throws(()=>selectServingBytes({route:reviewedRoute,review:gateReview,directory,required:config.requiredApprovals,transport,detached},retained.rollback,raw,{...queue,promotion:undefined}),
   /Promotion required before serving/);
 const {browser,mcp}=await config.readActivated();
 assert.notEqual(browser.version,retained.live.version,'Activated browser stayed on parent version');
 assert.notEqual(mcp.version,retained.live.version,'Activated MCP stayed on parent version');
 const assets=compareStable(raw,release,browser,mcp,{receipts,directory,receiver:request.receiver});
 return {...release,parentSha256:parentPin,assets,transport:request.form??(transport!==undefined?'compact':'full'),
   ...(compactInventorySha256!==undefined?{compactInventorySha256}:{})};
}
export async function verifyActivated(config,pin,requestBytes,parentPin){
 const inputs=await verifiedInputs(config,pin);
 return comparePrepared({...inputs,config,requestBytes,parentPin});
}
export async function inspect(root,raw,pin,report){
 const {inspectGeneration}=await release(root);
 const status=await inspectGeneration(raw,pin,report);
 let records=0,head;
 for(const row of parentStatements(raw)){
   records++;
   if(row.path==='kernel-head.json')head=row.statement.predicate;
 }
 assert.equal(head.version,'1.52.0');
 return {...status,expectedParentRecords:records,mcpHead:head.version,receiver:'1.51.0',
   missing:[...status.missing,'sealed-byte rehearsal and recovery history','signed parent inventory','fresh publisher parent and rollback']};
}
if(process.argv[1]===import.meta.filename){
 const [mode,pin,input,path,extra,groupsPath,...rest]=process.argv.slice(2);
 assert.ok(!groupsPath||['prepare','signing-plan'].includes(mode),'Only prepare and signing-plan accept a group path');
 assert.ok(input&&path&&!rest.length&&/^[a-f0-9]{64}$/.test(pin));
 if(mode==='inspect'){
   const report=extra?JSON.parse(readFileSync(extra)).report:undefined;
   console.log(JSON.stringify(await inspect(input,readFileSync(path),pin,report),null,2));
 }else{
   assert.ok(['prepare','queue','compare','signing-plan'].includes(mode));
   const {default:config}=await import(pathToFileURL(resolve(input)));
   if(mode==='compare'){
     assert.ok(extra,'Missing pre-activation parent pin');
     console.log(JSON.stringify(await verifyActivated(config,pin,readFileSync(path),extra)));
   }else if(mode==='prepare'){
     const inputs=await verifiedInputs(config,pin);
     const {request,parent}=await replayPrepared({...inputs,config});
     const bytes=Buffer.from(canonical(request));
     let plan;
     if(groupsPath){
       assert.equal(request.form,'detached');
       const transport=await config.readCompactTransport(sha(inputs.raw),structuredClone(request));
       plan=await prepareDetachedGroups(inputs.raw,request,inputs.directory,transport,
         (query,variables)=>config.readGraphQL(query,variables));
     }
     writeFileSync(path,bytes,{mode:0o600,flag:'wx',flush:true});
     if(extra)writeFileSync(extra,parent.bytes,{mode:0o600,flag:'wx',flush:true});
     const result={unsignedSha256:sha(bytes),stagedArtifacts:request.stagedArtifacts.length,receiver:request.receiver,parentSha256:parent.sha256};
     if(plan){
       const groupBytes=Buffer.from(JSON.stringify(plan));
       writeFileSync(groupsPath,groupBytes,{mode:0o600,flag:'wx',flush:true});
       result.groupsSha256=sha(groupBytes);
       result.payloadBytes=plan.groups.map(g=>g.payloadBytes);
     }
     console.log(JSON.stringify(result));
   }else{
     const signing=mode==='signing-plan';
     assert.equal(Boolean(extra&&groupsPath),signing,signing?'Missing prepared groups or output':'Unexpected argument');
     const inputs=await verifiedInputs(config,pin);
     const {request}=await replayPrepared({...inputs,config});
     const bytes=Buffer.from(canonical(request));
     assert.ok(bytes.equals(readFileSync(path)),'Unsigned request changed');
     const transport=typeof config.readCompactTransport==='function'?await config.readCompactTransport(sha(inputs.raw),request):undefined;
     if(signing){
       const {signingPlan}=await import('./signing-plan.mjs');
       const plan=Buffer.from(JSON.stringify(signingPlan(inputs.raw,request,inputs.directory,transport,
         JSON.parse(readFileSync(extra)),config.resolverKeys)));
       writeFileSync(groupsPath,plan,{mode:0o600,flag:'wx',flush:true});
       console.log(JSON.stringify({signingPlanSha256:sha(plan),records:request.stagedArtifacts.length+1}));
     }else{
       const queue=await config.readQueue();
       const result=await reviewSelected({raw:inputs.raw,request,directory:config.reviewInputs.directory,queue,transport,config,activated:false});
       console.log(JSON.stringify(result));
     }
   }
 }
}
