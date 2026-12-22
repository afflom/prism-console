// Replay the read-only side of J-24 against deliberately inconsistent responses.
// Run the exact browser functions included in the independently pinned bundle.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
const raw=fs.readFileSync('build/bundle.json');
const bundle=JSON.parse(raw),report=JSON.parse(fs.readFileSync('build/preview-report.json'));
assert.equal(createHash('sha256').update(raw).digest('hex'),report.bundleSha256);
const journey=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys.find(j=>j.id===report.id);
const browser=bundle.assets['/manager-app.js'].bodyText;
const scripts=['release','journey-runtime'].map(name=>fs.readFileSync('src/'+name+'.js','utf8').trim());
for(const code of scripts)assert.ok(browser.includes(code));
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const digest=bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex');
let network;
const {observeReview,checkedReviewStatement}=vm.runInNewContext(scripts.join('\n')+'\n;({observeReview,checkedReviewStatement})',{
 AbortSignal,TextDecoder,UOR_TE:new TextEncoder(),canonJsonStr:canonical,
 uorBlake3Hex:bytes=>digest(bytes).slice(7),b64d:v=>Buffer.from(v,'base64'),fetch:(...args)=>network(...args)
});
const {candidateUuid,revision,parent,operations,releaseKappa}=report.preview;
const targetVersion=JSON.parse(Buffer.from(report.envelopes.proposal.payloadBase64,'base64')).predicate.targetVersion;
const approval={approvalUuid:report.approval,logIndex:4456000002};
const key={candidateUuid,candidateRevision:revision,expectedRevision:parent,releaseKappa,targetVersion};
const candidate={...key,operations,admission:{eligible:true,admissible:true,predecessorOk:true},
 status:'approved_ready_to_promote',logIndex:4456000001,approvals:[approval]};
const receipt={...approval,candidateUuid,releaseKappa,targetVersion,parent,target:revision,operations:digest(Buffer.from(canonical(operations)))};
const headers={'cache-control':'private, no-store','x-uor-candidate-uuid':candidateUuid,'x-uor-candidate-revision':revision};
const skipped={...candidate,candidateUuid:'1'.repeat(80),status:'superseded',logIndex:4456000003};
const verify=async(mutate=()=>{})=>{
 const input=structuredClone({queue:[skipped,candidate],receipt,journey,headers,status:200});
 mutate(input);
 const calls=[];
 network=async(path,options)=>{
   calls.push([path,options]);
   if(path==='/graphql')return {status:200,json:async()=>({data:{releaseProposals:input.queue}})};
   return {status:input.status,headers:new Headers(input.headers)};
 };
 const row=await observeReview(input.journey,{revision:parent},input.receipt);
 for(const [path,options]of calls){
   assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
   if(path==='/graphql'){
     assert.equal(options.method,'POST');
     assert.deepEqual(JSON.parse(options.body),{query:'{ releaseProposals }'});
     assert.deepEqual(Object.keys(options.headers),['content-type']);
   }else{
     assert.equal(path,'/?candidate='+candidateUuid);
     assert.ok(!options.method&&!options.body&&!options.headers);
   }
 }
 return {row:JSON.parse(JSON.stringify(row)),count:calls.length};
};
assert.deepEqual(await verify(),{row:report.diagnostic.row,count:2});
const faults=[
 [0,x=>x.journey.steps.reverse()],[0,x=>x.journey.execution.checks.pop()],
 [0,x=>x.journey.execution.admission.shift()],[0,x=>x.journey.execution.states.push('superseded')],
 [0,x=>x.journey.execution.confirm='ready_to_sign'],
 [1,x=>x.queue.push(x.queue[1])],[1,x=>x.queue[1].admission.eligible=false],
 [1,x=>x.queue[1].admission.predecessorOk=false],[1,x=>x.queue[1].admission.admissible=false],
 [1,x=>x.queue[1].expectedRevision=revision],[1,x=>x.queue[1].candidateUuid='../../unrelated'],
 [2,x=>x.headers['cache-control']='public'],[2,x=>x.headers['x-uor-candidate-uuid']=skipped.candidateUuid],
 [2,x=>x.headers['x-uor-candidate-revision']=parent],[2,x=>x.status=404],
 [2,x=>x.receipt=null],[2,x=>x.queue[1].status='ready_to_sign'],
 [2,x=>x.queue[1].approvals.push(x.queue[1].approvals[0])],[2,x=>x.receipt.logIndex--],
 [2,x=>x.receipt.approvalUuid=candidateUuid],[2,x=>x.receipt.targetVersion='9.0.0'],
 [2,x=>x.receipt.parent=revision],[2,x=>x.receipt.target=parent],[2,x=>x.queue[1].operations.pop()]
];
for(const [count,mutate] of faults){
 const r=await verify(mutate);
 assert.equal(r.count,count,String(mutate));assert.equal(r.row.pass,false,String(mutate));
}
const statement=JSON.parse(Buffer.from(report.envelopes.approval.payloadBase64,'base64'));
const pack=value=>{
 const payload=Buffer.from(JSON.stringify(value)),payloadType='application/vnd.in-toto+json';
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
 return {payloadType,payloadBase64:payload.toString('base64'),paeBase64:pae.toString('base64')};
};
const legit=pack(statement);
assert.equal(checkedReviewStatement(legit,key,'approval').candidateUuid,candidateUuid);
assert.throws(()=>checkedReviewStatement({...legit,paeBase64:'AAAA'},key,'approval'),/signing bytes/);
for(const change of [s=>s.subject.pop(),s=>s.subject[1].name='unexpected',s=>s.predicateType='untrusted',
 s=>s.predicate.candidateRevision=parent,s=>s.predicate.targetVersion='2.0.0',s=>s.predicate.decision='declined',
 s=>s.predicate.releaseKappa='stale',s=>s.predicate.candidateUuid=skipped.candidateUuid]){
 const bad=structuredClone(statement);change(bad);
 assert.throws(()=>checkedReviewStatement(pack(bad),key,'approval'),/does not match/);
}
console.log('Verified read-only preview with a superseded row and rejected '+faults.length+' journey faults and nine malformed or mismatched signing requests.');
