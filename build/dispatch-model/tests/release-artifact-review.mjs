// Independent artifact envelopes for the countersignature adapter. No
// publisher or signer is connected and no fixture is an admission receipt.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {releaseReview as original} from '../src/release-review.mjs';
import {operationImage} from '../verifier/operation-review.mjs';
import {decisionImage,sharedEditorImage,sharedFormsImage} from '../verifier/proposal-decisions.mjs';
import {parse} from 'acorn';

const sha=text=>createHash('sha256').update(text).digest('hex');
const base64=text=>Buffer.from(text).toString('base64');
const file=process.argv[2];
const combined=file==='--shared-editor'||file==='--shared-forms';
const fixtures={'--shared-forms':['shared-forms',sharedFormsImage],'--shared-editor':['shared-editor',sharedEditorImage],'--proposal-decisions':['proposal-decisions',decisionImage],'--operation-review':['operation-review',operationImage]};
if(file)assert.ok(Object.hasOwn(fixtures,file));
const [name,pin]=file?fixtures[file]:['release-models'];
const raw=readFileSync('build/'+name+'.json');
if(pin)assert.equal(sha(raw),pin);
const image=JSON.parse(raw);
const app=image.assets['/manager-app.js'].bodyText;
const protocol=JSON.parse(app.match(/^const reviewProtocol=(.*);$/m)[1]);
let releaseReview=original,wrapper;
const pending=new Set();
function observe(obj,path=''){
 for(const [key,value] of Object.entries(obj)){
  const name=path+key;
  if(typeof value==='object')observe(value,name+'.');
  else{
   pending.add(name);
   Object.defineProperty(obj,key,{get(){pending.delete(name);return value}});
  }
 }
}
// A test-only wire contract renames the field in the declaration and
// in the model. No changed contract is compiled or sent.
const renamed=process.argv[3]==='--rename';
assert.equal(process.argv.length,renamed?4:file?3:2);
const field=renamed?'uploadedParts':'stagedArtifacts';
const otherField=renamed?'stagedArtifacts':'uploadedParts';
if(renamed){
 assert.ok(combined);
 const fields=protocol.candidate.fields;
 assert.equal(fields.at(-1),'stagedArtifacts');
 fields[fields.length-1]=field;
 protocol.policy.decision.artifacts=field;
}
if(protocol.policy.decision)observe(protocol.policy.decision);
if(pin){
 const tree=parse(app,{ecmaVersion:'latest',sourceType:'module'}).body;
 const wrappers=tree.filter(n=>n.id?.name==='proposalReview');
 assert.equal(wrappers.length,1);
 const fn=wrappers[0];
 wrapper=Function('releaseReview','reviewProtocol','testnetReview','canonJsonStr','uorSha256Hex','releaseDigest','UOR_TE','b64e',
  app.slice(fn.start,fn.end)+';return proposalReview()');
 const nodes=tree.filter(n=>n.id?.name==='releaseReview');
 assert.equal(nodes.length,1);
 const {start,end}=nodes[0];
 // The test's only accepted receipt is the original fixture object.
 releaseReview=Function('admittedReceipt','return '+app.slice(start,end))(r=>r===receipt&&r.releaseReady===true);
}else assert.deepEqual(protocol.policy,JSON.parse(readFileSync('models/release-review.json')));
const gate=releaseReview(protocol,null,{canonical,sha,base64,bytes:t=>Buffer.from(t)});
const namespace='uor://uor/containers',payloadType='application/vnd.in-toto+json';
function prepare(statement,fields){
 const json=JSON.stringify(statement);
 return {...fields,statement,payloadType,payloadBase64:base64(json),
   paeBase64:base64('DSSEv1 28 '+payloadType+' '+Buffer.byteLength(json)+' '+json)};
}
for(const kind of ['chunk','kernel-head']){
 const chunk=kind==='chunk';
 const blake3='blake3:'+'b'.repeat(64),sha256='a'.repeat(64);
 const path=chunk?'/index.html':'kernel-head.json';
 const predicate=chunk?{blake3,path,chunkIndex:0,chunkCount:1}:
   {version:'1.53.0',kernelSha256:sha256,kernelBlake3:blake3};
 const item={kind,path,label:path,blake3,sha256,tagSha256:sha(kind),artifactUuid:'1'.repeat(80),
   predicateSha256:sha(canonical(predicate))};
 const proposal={candidateUuid:'2'.repeat(80),targetVersion:'1.53.0',[field]:[item]};
 const fields={proposal:proposal.candidateUuid,artifactUuid:item.artifactUuid,kind,label:path,productionTag:item.tagSha256};
 const statement={_type:'https://in-toto.io/Statement/v1',subject:[
   {name:namespace,digest:{sha256:item.tagSha256}},
   {name:namespace+(chunk?'/chunk/'+blake3:'/edge-kernel-head/'+sha256),digest:{sha256:item.predicateSha256}}],
   predicateType:'https://uor.foundation/predicates/'+(chunk?'uorc-chunk':'edge-kernel-head')+'/v1',predicate};
 const reply=prepare(statement,fields);
 await gate.countersign(reply,proposal,item);
 if(combined){
  // A matching item only in the other collection is not a selection.
  const stale={...item,artifactUuid:'7'.repeat(80)};
  await gate.countersign(reply,{...proposal,[otherField]:[stale]},item);
  await assert.rejects(gate.countersign(reply,{...proposal,[otherField]:[item],[field]:[stale]},item));
  await assert.rejects(gate.countersign(reply,{...proposal,[otherField]:[item],[field]:undefined},item));
 }
 for(const edit of [d=>d.subject.reverse(),d=>d.subject[1].name+='x',d=>d.predicateType+='x',
   d=>d.predicate.extension=true,d=>d.predicate={}]){
   const doc=structuredClone(statement);
   edit(doc);
   await assert.rejects(gate.countersign(prepare(doc,fields),proposal,item));
 }
 for(const field of ['proposal','artifactUuid','productionTag','paeBase64','payloadBase64'])
   await assert.rejects(gate.countersign({...reply,[field]:reply[field]+'x'},proposal,item));
 console.log(kind,'matched, 10 altered replies refused');
}

// Assemble a reviewed kernel proposal independently of the producer. The
// fixture exercises the comparison contract without issuing a promotion.
const {blake3}=await import('@noble/hashes/blake3');
const digest=text=>'blake3:'+Buffer.from(blake3(Buffer.from(text))).toString('hex');
const testnet=JSON.parse(app.match(/^const testnetReview=(.*);$/m)[1]);
const reviewer=pin?wrapper(releaseReview,protocol,testnet,canonical,sha,digest,new TextEncoder(),base64):releaseReview(protocol,testnet,{canonical,sha,digest,base64,bytes:t=>Buffer.from(t)});
const {compare}=reviewer;
const parent=sha('review-parent'),targetVersion='1.53.0';
const receipt={parentRevision:parent,releaseReady:true,kernel:{sha256:sha('wasm'),blake3:digest('wasm')},
  bundleBlake3:digest('bundle'),outputs:{'/index.html':digest('html')}};
const artifacts=['kernel-head.json','/index.html','/kernel/uor-kernel-bundle.json'].map((path,i)=>({
 kind:i?'chunk':'kernel-head',path,artifactUuid:String(i+1).repeat(80),tagSha256:sha(path),
 predicateSha256:sha('predicate'+i),admissionSealSha256:sha('seal'+i),
 ...(i?{blake3:digest('part'+i)}:receipt.kernel)
}));
const ops=[{op:'upsert_concern',prism:'otel',payload:{id:'accepted-control',summary:'Fixture'}}];
const signal=structuredClone(testnet.contract.signal);
for(const field of testnet.contract.telemetry)signal.payload[field]=field==='operationsKappa'?
 digest(canonical(ops)):testnet.expected[field];
Object.assign(signal.payload,{standardsVerified:true,standardsFailed:0,standardsVerifiedCount:36,
 kernelSha256:receipt.kernel.sha256,kernelBundleBlake3:receipt.bundleBlake3});
const vars={expectedRevision:parent,targetVersion,summary:'Fixture kernel proposal',operations:[...ops,signal],[field]:artifacts};
const candidateRevision=sha(canonical({baseRevision:parent,operations:vars.operations}));
const core={type:'uor.graph.delta-candidate.v1',namespace,...vars,candidateRevision};
const releaseKappa=digest(canonical(core)),predicate={...core,releaseKappa};
const ledgerTag=sha(namespace+'#pure-kappa-ledger-v1');
const proposal=prepare({_type:'https://in-toto.io/Statement/v1',subject:[
 {name:namespace,digest:{sha256:ledgerTag}},
 {name:namespace+'/release/'+releaseKappa,digest:{sha256:sha(canonical(predicate))}}],
 predicateType:'https://uor.foundation/predicates/release-candidate/v1',predicate},
 {ledgerTag,releaseKappa,candidateRevision,targetVersion,admissible:true});
for(const route of ['scm','mcp']){
 const review={route,kind:'kernel',version:'1.52.0',vars,receipt};
 assert.deepEqual(await compare(proposal,review),predicate);
 for(const edit of [r=>r.receipt.releaseReady=false,r=>r.receipt.parentRevision=sha('other'),
   r=>r.receipt.kernel.sha256=sha('other'),r=>r.receipt.bundleBlake3=digest('other'),
   r=>r.vars[field].pop(),r=>r.vars[field].shift(),
   r=>r.vars[field][1].predicateSha256=sha('different'),
   r=>r.vars[field].reverse(),r=>r.vars.targetVersion='1.52.0',
   r=>r.vars.operations.at(-1).payload.standardsVerified=false]){
   const changed=structuredClone(review);
   edit(changed);
   if(pin&&canonical(changed.receipt)===canonical(receipt))changed.receipt=receipt;
   await assert.rejects(compare(proposal,changed));
 }
 console.log(route,'reviewed kernel proposal matched, 10 changes refused');
}

if(combined){
 // Exercise the public authorization entry. Keep a second collection in
 // the draft, but only the configured one belongs in the signed predicate.
 for(const route of ['scm','mcp']){
  let signs=0;
  async function check(selection,alternate,refresh=()=>{}){
   const input={...structuredClone(vars),[field]:structuredClone(selection),[otherField]:structuredClone(alternate)};
   const review={route,kind:'kernel',signer:'fixture',version:'1.52.0',vars:input,receipt};
   const latest={...review,vars:structuredClone(input)};
   await reviewer.authorize(structuredClone(proposal),review,async()=>{
    refresh(latest.vars);
    return {revision:parent,version:review.version};
   },()=>latest,(bytes,doc)=>{
    signs++;
    assert.equal(bytes,proposal.paeBase64);
    assert.deepEqual(doc,predicate);
    assert.ok(!Object.hasOwn(doc,otherField));
   });
  }
  const stale=structuredClone(artifacts);
  stale[0].sha256=sha('older kernel');
  await check(artifacts,stale);
  assert.equal(signs,1);
  for(const invalid of [undefined,[],stale,artifacts.slice(1),[...artifacts].reverse()]){
   await assert.rejects(check(invalid,artifacts));
   assert.equal(signs,1);
  }
  await assert.rejects(check(artifacts,stale,draft=>{
   [draft[field],draft[otherField]]=[draft[otherField],draft[field]];
  }));
  assert.equal(signs,1);
 }
 console.log(field,'selected across both routes, 12 pre-signing and 4 countersignature substitutions refused');
}

if(pin){
 // Recheck identity and contents after the await, even when receipt
 // replacements serialize to exactly the same bytes.
 for(const route of ['scm','mcp']){
  const edits=[
   (r,p,h)=>h.version='1.52.1',(r,p,h)=>h.revision=sha('stale'),
   r=>r.signer='other',r=>r.vars.summary+='!',
   r=>r.receipt=structuredClone(receipt),(r,p)=>p.paeBase64+='!',
   (r,p,h,latest)=>latest.receipt=structuredClone(receipt),
   (r,p,h,latest)=>latest.signer='different'
  ];
  for(const edit of [null,...edits]){
   const review={route,kind:'kernel',version:'1.52.0',signer:'fixture',vars:structuredClone(vars),receipt};
   const prepared=structuredClone(proposal),head={revision:parent,version:review.version};
   const latest={...structuredClone(review),receipt};
   let calls=0;
   const run=reviewer.authorize(prepared,review,async()=>{
    edit?.(review,prepared,head,latest);
    return head;
   },()=>latest,(bytes,expected)=>{
    calls++;assert.equal(bytes,proposal.paeBase64);assert.deepEqual(expected,predicate);
   });
   if(edit)await assert.rejects(run);else await run;
   assert.equal(calls,edit?0:1);
  }
 }
 console.log('Both kernel routes refused eight changes after comparison before calling the signer');
 for(const route of ['studio','scm','mcp']){
  for(const [version,targetVersion] of [['1.52.0','1.53.0'],['1.53.9','1.54.0'],['2.99.8','2.100.0']]){
   const payload={...testnet.contract.signal.payload};
   for(const key of testnet.contract.telemetry)payload[key]=key==='operationsKappa'?digest(canonical(ops)):testnet.expected[key];
   const operations=[...ops,{...testnet.contract.signal,payload}];
   const vars={expectedRevision:parent,summary:'Graph π',operations};
   const candidateRevision=sha(canonical({baseRevision:parent,operations}));
   const core={type:'uor.graph.delta-candidate.v1',namespace,expectedRevision:parent,targetVersion,summary:vars.summary,operations,candidateRevision};
   const releaseKappa=digest(canonical(core)),predicate={...core,releaseKappa};
   const prepared=prepare({_type:'https://in-toto.io/Statement/v1',subject:[
    {name:namespace,digest:{sha256:ledgerTag}},
    {name:namespace+'/release/'+releaseKappa,digest:{sha256:sha(canonical(predicate))}}],
    predicateType:'https://uor.foundation/predicates/release-candidate/v1',predicate},
    {ledgerTag,releaseKappa,candidateRevision,targetVersion,admissible:true});
   const review={route,kind:'graph',signer:'fixture',version,vars};
   let calls=0;
   const run=(record,selection)=>reviewer.authorize(record,selection,()=>({revision:parent,version}),()=>selection,
    (bytes,result)=>{calls++;assert.equal(bytes,prepared.paeBase64);assert.deepEqual(result,predicate)});
   await run(prepared,review);
   for(const change of [r=>r.route='constructor',r=>r.kind='kernel',r=>r.vars.targetVersion=targetVersion,
    r=>delete r.vars.summary,r=>delete r.signer,r=>r.vars[field]=[],r=>r.vars.expectedRevision='bad']){
    const changed=structuredClone(review);
    change(changed);
    await assert.rejects(run(prepared,changed));
   }
   for(const k of ['ledgerTag','payloadBase64','paeBase64','admissible',...protocol.policy.receipts]){
    await assert.rejects(run({...prepared,[k]:null},review));
   }
   assert.equal(calls,1);
  }
 }
 console.log('Three graph routes at three parent versions matched independent bytes and refused altered input');
}

assert.deepEqual([...pending],[],'Unused proposal rules');
