// Admission parity: carries the same raw inputs through preview, preparation,
// signing, signed submission and the ledger replay that applies a promoted
// candidate, on the native and the portable engine. Every case gets its own
// fixture ledger. Keys are disposable Ed25519 keys made in this process. The
// run records what each boundary answered; verifier/admission-parity.mjs
// judges the record without reading this file's expectations.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewAdmissionParity} from '../verifier/admission-parity.mjs';

const option=name=>{const at=process.argv.indexOf(name);return at<0?null:process.argv[at+1];};
const bundlePath=option('--bundle')??new URL('../build/handoff-files-child.json',import.meta.url);
const raw=fs.readFileSync(bundlePath,'utf8');
const bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const b3=value=>'blake3:'+host.blake3Hex(Buffer.from(value));
const key=()=>{const {privateKey}=crypto.generateKeyPairSync('ed25519');return {priv:privateKey,pub:crypto.createPublicKey(privateKey).export({format:'jwk'}).x};};
const proposer=key(),approver=key();
const proposerUri='uor://afflom/agents/antigravity',approverUri='uor://afflom';
const bearer=(sub,pair)=>{
 const claims=Buffer.from(JSON.stringify({sub,publicKeyRaw:pair.pub,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 return 'Bearer uor1.'+claims+'.'+crypto.sign(null,Buffer.from('uor1.'+claims),pair.priv).toString('base64url');
};
const asProposer={authorization:bearer(proposerUri,proposer)},asApprover={authorization:bearer(approverUri,approver)};
const type='application/vnd.in-toto+json';
const pae=payload=>Buffer.concat([Buffer.from('DSSEv1 '+type.length+' '+type+' '+payload.length+' '),payload]);
const envelope=(statement,pair)=>{
 const payload=Buffer.from(JSON.stringify(statement));
 return {payloadType:type,payloadBase64:payload.toString('base64'),signatureBase64:crypto.sign(null,pae(payload),pair.priv).toString('base64'),publicKeyRaw:pair.pub};
};
const signPrepared=(prepared,pair)=>({payloadType:prepared.payloadType,payloadBase64:prepared.payloadBase64,
 signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),pair.priv).toString('base64'),publicKeyRaw:pair.pub});
const codes=list=>(list??[]).map(item=>item.code);

// One world is one kernel instance over one empty fixture ledger.
let worlds=0;
async function world(portable){
 const fixtures=await import(new URL('./fixtures.mjs',import.meta.url).href+'?world='+(++worlds));
 const ledger=globalThis.fetch;
 const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
 const kernel={...decoded,compiled,chunkManifest:new Map(),trustedKeys:new Set(),publisherDirectory:fixtureDirectory(
   {subject:proposerUri,publicKey:{raw:proposer.pub},role:'maintainer'},{subject:approverUri,publicKey:{raw:approver.pub},role:'maintainer'})};
 let id=0;
 const call=async(name,args,headers={})=>{
  globalThis.fetch=ledger;
  const url=new URL('https://prism.uor.foundation/mcp');
  const request=new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},
    body:JSON.stringify({jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}})});
  const response=await host.runKernelRequest(kernel,null,request,url);
  const body=JSON.parse(await response.text());
  return {status:response.status,body:body.result?.structuredContent??body};
 };
 const gql=(query,variables={},headers={})=>call('execute_graphql',{query,variables},headers);
 const state=async()=>{
  const data=(await gql('{ workspace { version revision } releaseProposals }')).body.data;
  return {version:data.workspace.version,revision:data.workspace.revision,proposals:(data.releaseProposals??[]).map(row=>(
    {candidateUuid:row.candidateUuid,status:row.status,admissible:row.admission.admissible,codes:codes(row.admission.contradictions)}))};
 };
 // Writes a signed candidate to the ledger without asking the kernel.
 const log=async(statement,pair)=>{
  const payload=Buffer.from(JSON.stringify(statement));
  const pem=crypto.createPublicKey(pair.priv).export({type:'spki',format:'pem'});
  const dsse={payloadType:type,payload:Buffer.from(payload.toString('base64')).toString('base64'),signatures:[{keyid:'',
    sig:Buffer.from(crypto.sign(null,pae(payload),pair.priv).toString('base64')).toString('base64'),publicKey:Buffer.from(pem).toString('base64')}]};
  const entry={apiVersion:'0.0.2',kind:'intoto',spec:{content:{hash:{algorithm:'sha256',value:sha(canonical(dsse))},
    payloadHash:{algorithm:'sha256',value:sha(payload)},envelope:dsse}}};
  const reply=await ledger('https://rekor.sigstore.dev/api/v1/log/entries',{method:'POST',body:JSON.stringify(entry)});
  return Object.keys(await reply.json())[0];
 };
 const kinds=from=>fixtures.capturedPosts.slice(from).map(post=>{
  const content=JSON.parse(typeof post==='string'?post:post.body??JSON.stringify(post)).spec.content;
  const statement=JSON.parse(Buffer.from(Buffer.from(content.envelope.payload,'base64').toString(),'base64').toString());
  return statement.predicateType??statement.predicate?.type??'unknown';
 });
 return {call,gql,state,log,kinds,writes:()=>fixtures.capturedPosts.length};
}

const witnessFields=['allPassed','userAdmissible','userContradictions','orphans','plantedDefectsCaught','plantedDefectsTotal','ruleTableRankCount',
 'closureGates','operationsKappa','batteryRevision','ruleTableKappa','specVersion','admissionKernelVersion'];
const withWitness=async(w,item)=>{
 if(!item.witness)return item.operations;
 const honest=await witnessFor(w,item.operations);
 return [...item.operations,{...honest,payload:{...honest.payload,plantedDefectsCaught:honest.payload.plantedDefectsCaught-1,allPassed:false}}];
};
async function witnessFor(w,operations){
 const report=(await w.call('prism_verify_testnet',{operations})).body;
 return {op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO',...Object.fromEntries(witnessFields.map(name=>[name,report[name]]))}};
};
const prepare=(w,operations,revision)=>w.gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
 {r:revision,s:'Admission parity',o:operations},asProposer);
// Builds the candidate statement the kernel would have prepared for these operations.
const statementFor=(template,operations)=>{
 const predicate={...template.predicate,operations};
 delete predicate.releaseKappa;
 predicate.candidateRevision=sha(canonical({baseRevision:predicate.expectedRevision,operations}));
 const releaseKappa=b3(canonical(predicate)),full={...predicate,releaseKappa};
 return {_type:template._type,subject:[template.subject[0],{name:full.namespace+'/release/'+releaseKappa,digest:{sha256:sha(canonical(full))}}],
   predicateType:template.predicateType,predicate:full};
};
const submitted=reply=>{
 const answer=reply.body.data?.submitGraphDelta;
 if(answer)return {admitted:answer.admitted===true,codes:codes(answer.contradictions),candidateUuid:answer.candidateUuid??null};
 const message=reply.body.errors?.[0]?.message??reply.body.error?.message??'';
 const match=/^ADMISSION_REJECTED \[([A-Z_]+)\]/.exec(message);
 return {admitted:false,codes:match?[match[1]]:[],error:match?undefined:message,candidateUuid:null};
};

const control=[{op:'upsert_concern',prism:'otel',payload:{id:'parity-control',summary:'Audit remediation verified',pattern:'pat.independent-verifier-evidence-closure'}}];
const cases=[
 {name:'empty-console-concern',expect:'reject',operations:[{op:'upsert_concern',prism:'console-ui'}]},
 {name:'unknown-pattern-not-implemented',expect:'reject',operations:[{op:'upsert_concern',prism:'console-ui',payload:{id:'parity-b1',pattern:'pat.nonexistent-pattern',implemented:false,summary:'Check changed data'}}]},
 {name:'unknown-pattern',expect:'reject',operations:[{op:'upsert_concern',prism:'console-ui',payload:{id:'parity-b2',pattern:'pat.nonexistent-pattern',summary:'Check changed data'}}]},
 {name:'known-pattern-not-implemented',expect:'reject',operations:[{op:'upsert_concern',prism:'console-ui',payload:{id:'parity-b3',pattern:'pat.independent-verifier-evidence-closure',implemented:false,summary:'Check changed data'}}]},
 {name:'altered-witness',expect:'reject',witness:'altered',operations:control},
 {name:'valid-control',expect:'admit',operations:control}
];

async function runCase(portable,item){
 const row={case:item.name,expect:item.expect};
 // Preview and preparation, one ledger.
 const w=await world(portable);
 const operations=await withWitness(w,item);
 row.inputSha256=sha(canonical(operations));row.operations=operations;
 const start=await w.state();
 const verdict=(await w.gql('query($o:JSON!){evaluateGraphDelta(operations:$o)}',{o:operations})).body.data.evaluateGraphDelta;
 const testnet=(await w.call('prism_verify_testnet',{operations:operations})).body;
 const mutate=(await w.call('prism_mutate',{operations:operations},asProposer)).body;
 row.evaluator={kernelSha256:verdict.kernelSha256,ruleTableKappa:testnet.ruleTableKappa,batteryRevision:testnet.batteryRevision,
   admissionKernelVersion:testnet.admissionKernelVersion,specVersion:testnet.specVersion};
 row.preview={evaluateGraphDelta:{admissible:verdict.admissible,codes:codes(verdict.contradictions)},
   prism_verify_testnet:{admissible:testnet.userAdmissible,codes:codes(testnet.userContradictions)},
   prism_mutate:{admissible:mutate.admissible!==false&&!mutate.contradictions?.length,codes:codes(mutate.contradictions)}};
 const full=item.expect==='admit'?[...operations,await witnessFor(w,operations)]:operations;
 const prepared=(await prepare(w,full,start.revision)).body;
 const statement=prepared.data?.prepareGraphDeltaStatement;
 const tool=(await w.call('prism_prepare_release_delta',{operations:full,summary:'Admission parity'},asProposer)).body;
 row.preparation={prepareGraphDeltaStatement:{prepared:Boolean(statement?.statement),codes:codes(prepared.contradictions)},
   prism_prepare_release_delta:{prepared:tool.prepared===true,codes:codes(tool.contradictions)}};
 row.signing={payloadIssued:Boolean(statement?.paeBase64)};
 row.entryWrites=w.writes();
 const afterEntry=await w.state();
 row.entryState={before:{version:start.version,revision:start.revision},after:{version:afterEntry.version,revision:afterEntry.revision},proposals:afterEntry.proposals.length};

 // A valid statement supplies the namespace tag and target version for hand-built ones.
 const controlOps=[...control,await witnessFor(w,control)];
 const template=(await prepare(w,controlOps,start.revision)).body.data.prepareGraphDeltaStatement.statement;
 assert.equal(JSON.stringify(statementFor(template,controlOps)),JSON.stringify(template),'hand-built statement equals the prepared one');
 const candidate=statement?.statement??statementFor(template,operations);
 row.statementSha256=sha(JSON.stringify(candidate));

 // Signed submission, a fresh ledger.
 const s=await world(portable);
 const submission=submitted(await s.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:envelope(candidate,proposer)},asProposer));
 const afterSubmit=await s.state();
 row.submission={admitted:submission.admitted,codes:submission.codes,error:submission.error,writes:s.writes(),writeKinds:s.kinds(0),
   proposals:afterSubmit.proposals.length,state:{version:afterSubmit.version,revision:afterSubmit.revision}};

 // Ledger replay, a fresh ledger: the signed candidate is already in the log.
 const r=await world(portable);
 const uuid=await r.log(candidate,proposer);
 const base=r.writes();
 const read=(await r.state()).proposals.find(entry=>entry.candidateUuid===uuid);
 const store={readBack:read?{status:read.status,admissible:read.admissible,codes:read.codes}:null,approval:false,promotion:false};
 const approval=(await r.gql('mutation($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',{p:uuid},asApprover)).body;
 const approvalStatement=approval.data?.prepareReleaseApprovalStatement;
 store.approvalOffered=Boolean(approvalStatement?.paeBase64);
 if(!store.approvalOffered)store.approvalRefusal=approval.error?.message??null;
 if(store.approvalOffered){
  const signed=(await r.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',{p:uuid,d:signPrepared(approvalStatement,approver)},asApprover)).body;
  store.approval=signed.data?.submitReleaseSignature?.approved===true;
  if(!store.approval)store.approvalRefusal=signed.errors?.[0]?.message??signed.error?.message??null;
  const promotion=(await r.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',{p:uuid},asApprover)).body.data?.preparePromotionStatement;
  if(promotion?.paeBase64){
   const deployed=(await r.gql('mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',{p:uuid,d:signPrepared(promotion,approver)},asApprover)).body;
   store.promotion=deployed.data?.deployApprovedRelease?.promoted===true;
  }
 }
 const end=await r.state();
 store.kernelWrites=r.writes()-base;
 store.writeKinds=r.kinds(base);
 store.state={before:{version:start.version,revision:start.revision},after:{version:end.version,revision:end.revision}};
 store.applied=end.revision!==start.revision;
 row.store=store;
 return row;
}

async function inputBoundaries(portable){
 const w=await world(portable);
 const uri='uor://prism/prisms/parity-sample';
 const validate=(await w.call('prism_model_graph',{action:'validate_completeness',uri})).body;
 const create=(await w.call('prism_model_graph',{action:'create_prism_graph',prism:'parity-sample',uri,title:'Parity sample'})).body;
 const before=w.writes(),start=await w.state();
 const operations=cases[1].operations;
 const put=(await w.call('prism_workspace_draft',{action:'put',draftId:'parity-draft',operations,summary:'diagnostic'},asProposer)).body;
 const signing=await w.gql('query($p:String!,$r:String){releaseSigningPayloads(proposal:$p,role:$r)}',{p:put.rekorUuid??'parity-draft',r:'propose-and-approve'},asProposer);
 const approval=await w.gql('mutation($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',{p:put.rekorUuid??'parity-draft'},asApprover);
 const end=await w.state();
 return {
  bareUriValidation:{ok:validate.ok,codes:codes(validate.contradictions),templateGenerated:validate.templateGenerated===true,missingFacets:validate.missingFacets?.length??0},
  explicitCreation:{ok:create.ok,templateGenerated:create.templateGenerated===true,facets:Object.keys(create.prismModel?.facets??{}).length},
  diagnosticDraft:{inputSha256:sha(canonical(operations)),stored:put.stored===true,writes:w.writes()-before,writeKinds:w.kinds(before),
    signingStatus:signing.status,signingRefusal:signing.body.error?.message??null,approvalStatus:approval.status,approvalRefusal:approval.body.error?.message??null,
    proposals:end.proposals.length,state:{before:{version:start.version,revision:start.revision},after:{version:end.version,revision:end.revision}}}
 };
}

const engines=[];
for(const portable of [false,true]){
 const rows=[];
 for(const item of cases)rows.push(await runCase(portable,item));
 engines.push({engine:portable?'portable':'native',inputs:await inputBoundaries(portable),cases:rows});
}
// Keys differ per run, so compare the engines on everything except signed bytes.
const comparable=entry=>JSON.parse(JSON.stringify(entry,(name,value)=>name==='statementSha256'?undefined:value));
assert.deepEqual(comparable({...engines[1],engine:'native'}),comparable(engines[0]),'native and portable engines agree');

const record={type:'prism.admission-parity.v1',bundleSha256:sha(raw),kernelSha256:bundle.manifest.sha256,
 scope:'fixture ledger, disposable Ed25519 keys, external fetch disabled',engines};
const out=option('--evidence');
if(out)fs.writeFileSync(out,JSON.stringify(record,null,1)+'\n');
const review=reviewAdmissionParity(raw,record);
record.review=review;
if(out)fs.writeFileSync(out,JSON.stringify(record,null,1)+'\n');
console.log(JSON.stringify(review,null,1));
assert.equal(review.recordConsistent,true);
if(process.argv.includes('--require-parity'))assert.deepEqual(review.open,[],'every boundary must agree');
console.log('admission parity record: '+(review.open.length?review.open.length+' open difference(s)':'all boundaries agree'));
