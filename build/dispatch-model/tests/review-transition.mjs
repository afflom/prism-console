// Keep the original manager evidence and origin arguments across activation.
// The publisher supplies the child's verified installation identity separately.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {operatorRun} from './independent-review-operator.mjs';
import {remote} from './reader-session.mjs';
import {installationReceipt,reviewSessions,preparePublisherReview} from '../verifier/publisher-review.mjs';
import {reviewIndependentReview} from '../verifier/independent-review.mjs';
import {network} from './network.mjs';

const edge='/artifacts/edge-translator-shim.js';
export function transition(session,child,send){
 const {root,release,origin,identity,load}=session;
 const expected=child?release:root;
 const installed=child?.installation??identity;
 if(child){
   const receipt=installationReceipt(installed,child.receipt);
   assert.equal(receipt.ledgerSha256,identity.ledgerSha256,'The successor needs the same ledger');
   assert.notEqual(receipt.installationSha256,identity.installationSha256);
   assert.equal(receipt.bundleSha256,release,'Wrong child installation');
   const first=load('lineage');
   assert.equal(first.installation,root);
   assert.equal(first.trustedRoot,root);
   assert.equal(first.bundleSha256,release);
   assert.equal(receipt.entryPointSha256,new Map(first.assets).get(edge),'Wrong child translator');
 }
 return {...session,async open(digest){
   assert.equal(digest,expected,'Stage requested another installation');
   let refused;
   return remote({origin,identity:installed},async(url,init)=>{
     if(refused)throw refused;
     const reply=await send(url,init);
     try{
       assert.equal(reply.headers.get('x-prism-installation'),expected,'The installed image changed');
     }catch(error){refused=error;throw error}
     return reply;
   });
 }};
}
export function collect(session,child,observations,refusals){
 // No private stage object is spread into the review. Only the recorded
 // session rows from the six reviewer processes belong in this section.
 transition(session,child);
 const {load,subject:reviewer,directory}=session;
 const generations=['lineage','successor'].map(load);
 const sessions=['lineage-session','evidence-session','reopen-session','successor-session']
   .flatMap((stage,i)=>{
     const {sessions}=load(stage);
     assert.equal(sessions.length,[1,3,1,1][i]);
     return sessions.map(({step,installation,ledgerSha256,responses})=>({step,installation,ledgerSha256,responses}));
   });
 reviewSessions(sessions,generations,session.identity.ledgerSha256);
 const evidence=load('evidence');
 assert.equal(evidence.origin.freshStandardsObservation,true);
 assert.equal(evidence.origin.standards,'observed');
 assert.ok(Array.isArray(refusals)&&refusals.length>0);
 const record={type:'prism.independent-review.v1',environment:'publisher',generations,evidence,refusals,publisher:{sessions}};
 const trusted={...child,observations,reviewer,directory};
 const signingRequest=preparePublisherReview(record,trusted);
 return {record,signingRequest,verify(envelope){
   const signed={...record,publisher:{sessions,envelope}};
   return {signed,review:reviewIndependentReview(signed,trusted)};
 }};
}
const read=file=>JSON.parse(readFileSync(file));
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [stage,config,...args]=process.argv.slice(2);
 const rootStage=['lineage','evidence','save','reopen'].includes(stage);
 const session=operatorRun(config,network,{rootStage});
 const final=['successor','collect','verify'].includes(stage);
 const child=final?{installation:read(args.shift()),receipt:readFileSync(args.shift())}:undefined;
 if(stage==='collect'||stage==='verify'){
   assert.equal(args.length,stage==='collect'?2:3);
   const result=collect(session,child,read(args[0]).evidence,read(args[1]));
   if(stage==='collect')session.store('publisher-request',result.signingRequest);
   else{
     const {signed,review}=result.verify(read(args[2]));
     session.store('publisher',signed);
     console.log(JSON.stringify(review));
   }
 }else{
   const {runStage,reviewerStages}=await import('./independent-review.mjs');
   assert.ok(reviewerStages.includes(stage));
   assert.equal(args.length,stage==='save'?1:0);
   await runStage(stage,transition(session,child,network),...args);
 }
}
