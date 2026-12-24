import {decisionImage,proposalDecisions,sharedEditorImage,sharedEditorConsumer} from '../verifier/proposal-decisions.mjs';
// Check the complete emitted authorization path against independently
// assembled statement bytes. Receipt admission and signing are local spies.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {grantVersionImage,graphConsumer} from '../verifier/graph-version.mjs';
import {operationImage,operationReview} from '../verifier/operation-review.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const bytes=x=>Buffer.from(x),base64=x=>bytes(x).toString('base64');
const combined=process.argv[2]==='--shared-editor';
const decision=combined||process.argv[2]==='--proposal-decisions';
const parent=process.argv[2]==='--parent';
assert.equal(process.argv.length,decision||parent?3:2);
const raw=readFileSync(combined?'build/shared-editor.json':decision?'build/proposal-decisions.json':parent?'build/grant-version.json':'build/operation-review.json');
assert.equal(sha(raw),combined?sharedEditorImage:decision?decisionImage:parent?grantVersionImage:operationImage);
const page=JSON.parse(raw).assets['/manager-app.js'].bodyText;
const nodes=parse(page,{ecmaVersion:'latest',sourceType:'module'}).body;
function declaration(name){
 const found=nodes.filter(n=>(n.id??n.declarations?.[0]?.id)?.name===name);
 assert.equal(found.length,1,name);
 return page.slice(found[0].start,found[0].end);
}
const code=declaration('releaseReview');
assert.equal(sha(code),combined?sharedEditorConsumer:decision?proposalDecisions.consumer:parent?graphConsumer:operationReview.consumer);
const {protocol,testnet}=Function(declaration('reviewProtocol')+declaration('testnetReview')+
 'return {protocol:reviewProtocol,testnet:testnetReview}')();
const {namespace,suffix,envelope,candidate,policy}=protocol;
const revision=sha('fixture parent'),version='1.52.0';
const kernel={sha256:sha('kernel'),blake3:digest('kernel')},bundleBlake3=digest('bundle');
const key='/index.html',outputs={[key]:digest('html')};
const receipt={parentRevision:revision,kernel,bundleBlake3,outputs};
const admitted=canonical(receipt);
const reviewer=Function('admittedReceipt','return '+code)(r=>r===receipt&&canonical(r)===admitted)(
 protocol,testnet,{canonical,bytes,base64,sha,digest});
const artifact=(kind,path,blake3)=>({kind,path,blake3,artifactUuid:sha(path),
 tagSha256:sha('tag'+path),admissionSealSha256:sha('seal'+path)});
const staged=[{...artifact('kernel-head','head',kernel.blake3),...kernel},
 artifact('chunk','/kernel/uor-kernel-bundle.json',bundleBlake3),artifact('chunk',key,outputs[key])];
function sample(route,kind){
 const upgrade=kind==='kernel',targetVersion=upgrade?'1.52.1':'1.53.0';
 const changes=[{op:'upsert_concern',prism:'otel',payload:{id:'α'}},
  {op:'upsert_concern',prism:'otel',payload:{id:'β'}}];
 const {signal,telemetry}=testnet.contract,payload={...signal.payload};
 for(const name of telemetry)payload[name]=name==='operationsKappa'?digest(canonical(changes)):testnet.expected[name];
 if(upgrade)Object.assign(payload,{standardsVerified:true,standardsFailed:0,standardsVerifiedCount:36,
  kernelSha256:kernel.sha256,kernelBundleBlake3:bundleBlake3});
 const operations=[...changes,{...signal,payload}],summary='Review π • 🌐';
 const review={route,kind,version,signer:'first',vars:{expectedRevision:revision,summary,operations,
  ...upgrade?{targetVersion,stagedArtifacts:staged}:{}},...upgrade?{receipt}:{}};
 const core={type:candidate.type,namespace,expectedRevision:revision,targetVersion,summary,operations,
  ...upgrade?{stagedArtifacts:staged}:{},candidateRevision:sha(canonical({baseRevision:revision,operations}))};
 const releaseKappa=digest(canonical(core)),predicate={...core,releaseKappa};
 const ledgerTag=sha(namespace+suffix);
 const subject=[{name:namespace,digest:{sha256:ledgerTag}},
  {name:namespace+candidate.path+releaseKappa,digest:{sha256:sha(canonical(predicate))}}];
 const statement={_type:envelope,subject,predicateType:candidate.predicateType,predicate};
 const body=bytes(JSON.stringify(statement)),type=bytes(policy.payloadType);
 const pae=Buffer.concat([bytes('DSSEv1 '+type.length+' '),type,bytes(' '+body.length+' '),body]);
 const prepared={admissible:true,ledgerTag,releaseKappa,targetVersion,candidateRevision:core.candidateRevision,
  payloadType:policy.payloadType,payloadBase64:base64(body),paeBase64:base64(pae),statement};
 return {review,prepared:structuredClone(prepared),pae,predicate};
}
let accepted=0,refused=0;
for(const route of ['scm','mcp'])for(const kind of ['graph','kernel']){
 const before=[
  s=>{const [a,b,last]=s.review.vars.operations;s.review.vars.operations=[b,a,last]},
  s=>{s.prepared.payloadBase64=base64('changed')},
  s=>{s.prepared.paeBase64=base64('changed')},
  s=>{s.prepared.statement.predicate.summary='other'}
 ];
 const during=[
  s=>{s.head.revision=sha('stale')},
  s=>{s.head.version='1.53.0'},
  s=>{s.review.signer='second'},
  s=>{s.review.vars.summary='replaced'},
  s=>{s.prepared.paeBase64=base64('changed')}
 ];
 if(kind==='kernel'){
  before.push(s=>{s.review.vars.stagedArtifacts=staged.map((r,i)=>i===2?{...r,artifactUuid:sha('other')}:r)});
  during.push(s=>{s.review.vars.stagedArtifacts=[...staged].reverse()},
   s=>{s.review.vars.stagedArtifacts=staged.map((r,i)=>i===2?{...r,artifactUuid:sha('other')}:r)},
   s=>{s.review.receipt=structuredClone(receipt)});
 }
 for(const change of [null,...before,...during]){
  const s=sample(route,kind);
  s.head={revision,version};
  let calls=0,headReads=0,observed;
  if(before.includes(change))change(s);
  const send=()=>reviewer.authorize(s.prepared,s.review,async()=>{
   headReads++;
   if(during.includes(change))change(s);
   return s.head;
  },()=>s.review,(input,predicate)=>{calls++;observed={input,predicate}});
  if(change){
   await assert.rejects(send(),/Prepared statement|Testnet result|Proposal receipt changed|Stale proposal parent|Draft, prepared statement|Release receipt changed/);
   assert.equal(headReads,during.includes(change)?1:0);
   assert.equal(calls,0);
   refused++;
  }else{
   await send();
   assert.equal(headReads,1);
   assert.equal(calls,1);
   assert.deepEqual(Buffer.from(observed.input,'base64'),s.pae);
   assert.deepEqual(observed.predicate,s.predicate);
   accepted++;
  }
 }
}
console.log(accepted,'exact signing inputs and',refused,'refusals before signing');
