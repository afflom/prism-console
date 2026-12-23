// Compare the two emitted reviewers with an isolated admission oracle.
// No signature, live receipt or submission is produced.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {operationImage,operationReview} from '../verifier/operation-review.mjs';
import {grantVersionImage,graphConsumer} from '../verifier/graph-version.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewConfig} from '../verifier/browser-release.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js';
function fixture(file,pin,consumer){
 const bytes=readFileSync('build/'+file+'.json');
 assert.equal(sha(bytes),pin);
 const bundle=JSON.parse(bytes),source=JSON.parse(bundle.assets[sourcePath].bodyText);
 const page=bundle.assets['/manager-app.js'].bodyText;
 const nodes=parse(page,{ecmaVersion:'latest',sourceType:'module'}).body;
 const part=name=>{
  const hits=nodes.filter(n=>(n.id??n.declarations?.[0].id)?.name===name);
  assert.equal(hits.length,1);
  return page.slice(hits[0].start,hits[0].end);
 };
 const config=Function(part('reviewProtocol')+'return reviewProtocol;')();
 assert.deepEqual(config,reviewConfig(source));
 const code=part('releaseReview');
 assert.equal(sha(code),consumer);
 // Expose the inner check without changing its body.
 const open=Function('admittedReceipt','return '+code.replace('return{compare,authorize,wire,','return{checkOperations,compare,authorize,wire,'));
 return {config,open,bundle,source};
}
const before=fixture('grant-version',grantVersionImage,graphConsumer);
const after=fixture('operation-review',operationImage,operationReview.consumer);
assert.deepEqual(before.bundle.assets[edge],after.bundle.assets[edge]);
const copy=structuredClone(after.config);
delete copy.policy.review;
assert.deepEqual(copy,before.config);
const edits=[r=>r.wire.pae='payloadBase64',r=>r.staging.required='none',r=>r.evidence.count='other',r=>r.minimumChanges=0];
if(process.argv[2]==='--compiler'){
 const {bundle}=after,host=await loadHost(bundle.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 for(const edit of edits){
  const source=structuredClone(after.source);
  edit(source.graph.authoring.releasePolicy.review);
  assert.throws(()=>reviewConfig(source),/Unreviewed version policy/);
  const inputs=new Map(assets);
  inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(source))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const reply=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(reply.isError,true);
   assert.equal(reply.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
  }
  console.log('Both engines refused',edit.toString());
 }
 process.exit(0);
}
const {first,part,bundle:path,fields}=before.config.policy.staging;
const hex='a'.repeat(64),hash='blake3:'+hex;
const io={digest:sha,canonical,bytes:s=>Buffer.from(s),base64:b=>b.toString('base64')};
const artifact=(kind,path,id)=>({...Object.fromEntries(fields.map(k=>[k,'field'])),kind,path,artifactUuid:id,sha256:hex,blake3:hash});
const stages=[artifact(first,'head','1'),artifact(part,path,'2'),artifact(part,'asset','3')];
const receipt={parentRevision:7,kernel:{sha256:hex,blake3:hash},bundleBlake3:hash,outputs:{asset:hash}};
const signal={op:'event',payload:{prism:'fixture'}};
const verified={standardsVerified:true,standardsFailed:0,standardsVerifiedCount:1};
const release={kernelSha256:hex,kernelBundleBlake3:hash};
const testnet={contract:{signal,verified,release,telemetry:['operationsKappa','result']},expected:{result:'ok'}};
function sample(kernel){
 const changes=[{op:'edit',value:'π'}];
 const payload={...signal.payload,operationsKappa:sha(canonical(changes)),result:'ok',...kernel&&{...verified,...release}};
 return structuredClone({testnet,vars:{operations:[...changes,{...signal,payload}],expectedRevision:7,...kernel&&{stagedArtifacts:stages}},
  purpose:{staging:kernel?'verified':'none'},receipt:kernel?receipt:undefined});
}
function outcome(target,input,config=target.config){
 const {vars,purpose,receipt,prepared,statement,testnet}=structuredClone(input);
 const admitted=r=>Boolean(r)&&canonical(r)===canonical(input.receipt)&&!input.unadmitted;
 const review=target.open(admitted)(config,testnet,io);
 try{
  if(prepared)review.wire(prepared,statement);
  else review.checkOperations(vars,purpose,receipt);
  return 'accepted';
 }catch(e){return e.message}
}
const samples=[];
function compare(input,accepted=false){
 const expected=outcome(before,input);
 assert.equal(expected==='accepted',accepted,expected);
 assert.equal(outcome(after,input),expected);
 samples.push(input);
}
const minimum=sample(true);
minimum.vars.stagedArtifacts.pop();
minimum.receipt.outputs={[path]:hash};
compare(minimum,true);
for(const kernel of [false,true]){
 compare(sample(kernel),true);
 const mutations=[
  s=>s.vars.operations=[],s=>s.vars.operations.shift(),
  s=>s.vars.operations[0].value='x',s=>s.vars.operations[0]={op:'event',prism:'fixture'},
  s=>s.vars.operations[0]=signal,s=>delete s.testnet.expected.result,
  s=>s.vars.operations[1].payload.result='different',s=>s.vars.operations[1].extra=1,
  ...kernel?[
   s=>s.unadmitted=true,s=>s.receipt=undefined,s=>s.purpose.staging='other',
   s=>s.vars.expectedRevision++,s=>s.receipt.kernel.sha256='x',s=>s.receipt.kernel.blake3='x',
   s=>s.receipt.outputs={},s=>s.receipt.outputs.unknown=hash,s=>s.vars.stagedArtifacts[2].path='other',
   s=>s.vars.stagedArtifacts[2].artifactUuid='1',s=>s.vars.stagedArtifacts[1].path='other',
   s=>s.vars.stagedArtifacts[1].kind=first,s=>s.vars.stagedArtifacts[0].kind=part,
   s=>s.vars.stagedArtifacts.length=1,s=>s.vars.stagedArtifacts=undefined,
   ...fields.map(k=>s=>s.vars.stagedArtifacts[2][k]=''),
   ...Object.keys({...verified,...release}).map(k=>s=>delete s.vars.operations[1].payload[k]),
   ...[0,-1,0.5,2**53,'1'].map(v=>s=>s.vars.operations[1].payload.standardsVerifiedCount=v),
   s=>s.receipt.bundleBlake3=s.vars.operations[1].payload.kernelBundleBlake3='wrong',
   s=>s.receipt.kernel.sha256=s.vars.stagedArtifacts[0].sha256=s.vars.operations[1].payload.kernelSha256='wrong'
  ]:[s=>s.receipt=receipt,s=>s.vars.stagedArtifacts=stages]
 ];
 for(const mutate of mutations){const input=sample(kernel);mutate(input);compare(input)}
}
for(const value of ['','plain','π雪🤝','\n"\\','a'.repeat(4096)]){
 const statement={value},type=before.config.policy.payloadType,text=JSON.stringify(statement);
 const pae=['DSSEv1',Buffer.byteLength(type),type,Buffer.byteLength(text),text].join(' ');
 const prepared={payloadType:type,payloadBase64:Buffer.from(text).toString('base64'),paeBase64:Buffer.from(pae).toString('base64')};
 compare({prepared,statement},true);
 prepared.statement=statement;
 compare({prepared,statement},true);
 for(const k of Object.keys(prepared))compare({prepared:{...prepared,[k]:'bad'},statement});
}
// Each rule must change an observable result if tampered with in isolation.
function inspect(node,keys=[]){
 if(typeof node==='object')return Object.entries(node).reduce((n,[k,v])=>n+inspect(v,[...keys,k]),0);
 const config=structuredClone(after.config);
 let target=config.policy.review;
 for(const k of keys.slice(0,-1))target=target[k];
 target[keys.at(-1)]=typeof node==='number'?node+1:node+'!';
 assert.ok(samples.some(s=>outcome(after,s,config)!==outcome(before,s)),keys.join('.'));
 return 1;
}
console.log(samples.length,'outcomes matched,',inspect(after.config.policy.review),'values exercised');
function inventory(bundle){
 const {callbacks,decisions}=runtimeReview(bundle);
 const reviewed=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 return {reviewed,open:decisions.counts.modelTargetCallbacks};
}
const current=inventory(after.bundle);
assert.deepEqual(current,inventory(before.bundle));
console.log(current.reviewed.length,'reviews retained,',current.open,'open');
