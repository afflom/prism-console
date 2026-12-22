import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const ui=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const [graph,release]=ui.userJourneys.filter(j=>j.execution?.type==='scm.readback.v1');
const code=fs.readFileSync('src/scm-journey.js','utf8').trim();
assert.ok(bundle.assets['/manager-app.js'].bodyText.includes(code));
const target={revision:'a'.repeat(64)},subject='uor://handoff',owner='fixture';
function fixture(){
 const draft={draftId:'demo',owner:subject,durable:true,sealed:true,expectedRevision:'b'.repeat(64),rekorUuid:'1'.repeat(80)};
 const binding={releaseKappa:'blake3:'+'f'.repeat(64),targetVersion:'1.52.1',candidateRevision:'c'.repeat(64)};
 const statement={...binding,expectedRevision:target.revision,summary:'review',operations:[{op:'change'}]};
 const submitted={...binding,admitted:true,simdVerified:true,candidateUuid:'2'.repeat(80),rekorLogIndex:800};
 const row={...structuredClone(statement),candidateUuid:submitted.candidateUuid,logIndex:800,proposerUri:subject,status:'ready_to_sign',
   admission:{eligible:true,admissible:true,predecessorOk:true}};
 const ledger={owner:subject,count:1,drafts:[{...draft}],workspaceRevision:target.revision};
 const ack={draftId:draft.draftId,deleted:true,durable:true,rekorUuid:'3'.repeat(80),rekorLogIndex:801};
 const f={draft,owner,rows:[row],row,submitted,ledger,ack,mutations:0,statement,dk:'fixture'};
 const api=vm.runInNewContext(code+'\n;({finishGraphHandoff,observeHandoff,assemblyReadback,graphPredicate})',{
   state:{issuance:{certificate:{subject}}},privateIdentity:()=>f.owner,deriveDraftKey:async()=>f.dk,
   requireMatch:(ok,msg)=>assert.ok(ok,msg),sameRecord:(a,b)=>JSON.stringify(a)===JSON.stringify(b),
   accountMarker:()=>binding.releaseKappa,preparedStatement:x=>x,
   gql:async(q,args,opt)=>{
     if(q.includes('workspaceDrafts')){
       assert.equal(opt.requireAuth,true);
       assert.equal(opt.headers['x-uor-draft-key'],f.dk);
       return {workspaceDrafts:f.ledger};
     }
     if(q==='{ releaseProposals }'){
       if(f.switchAccount)f.owner='other';
       return {releaseProposals:f.rows};
     }
     if(q.includes('dismissWorkspaceDraft')){
       f.mutations++;
       assert.equal(args.id,draft.draftId);
       assert.equal(opt.requireAuth,true);
       assert.equal(opt.headers['x-uor-draft-key'],f.dk);
       f.ledger={...f.ledger,count:0,drafts:[]};
       return {dismissWorkspaceDraft:f.ack};
     }
     throw Error('Unexpected operation');
   }
 });
 f.submit=()=>api.finishGraphHandoff(draft,statement,submitted,owner,null);
 f.review=()=>api.observeHandoff(graph,target);
 f.api=api;
 return f;
}
const good=fixture();
assert.equal(await good.review(),null);
await good.submit();assert.equal((await good.review()).pass,true);assert.equal(good.mutations,1);
good.api.assemblyReadback({...good.draft,artifactManifest:[{},{}]},
 {receipt:{bundleBlake3:'digest',kernel:{sha256:'kernel'},sourceBlake3:'source',releaseReady:false},plan:{uploadCount:5}});
const held=await good.api.observeHandoff(release,target);
assert.equal(held.pass,false);assert.equal(held.evidence.steps.length,2);assert.equal(good.mutations,1);
let rejected=0;
for(const alter of [f=>f.submitted.candidateUuid='invalid',f=>f.submitted.candidateUuid=f.draft.rekorUuid,
 f=>f.submitted.simdVerified=false,f=>f.submitted.admitted=false,f=>f.submitted.targetVersion='changed',
 f=>f.submitted.releaseKappa='changed',f=>f.submitted.candidateRevision='changed',f=>f.owner='other',
 f=>f.switchAccount=true,f=>f.dk=null,f=>f.draft.owner='other',f=>f.draft.durable=false,
 f=>f.ledger.drafts[0].rekorUuid='9'.repeat(80),f=>f.ledger.workspaceRevision='changed',
 f=>f.ledger.count=0,f=>f.ledger.drafts[0].sealed=false,f=>f.ledger.owner='different',
 f=>f.rows=[],f=>f.rows.push(f.row),f=>f.row.admission.eligible=false,f=>f.row.admission.admissible=false,
 f=>f.row.admission.predecessorOk=false,f=>f.row.status='superseded',f=>f.row.logIndex--,
 f=>f.row.proposerUri='other',f=>f.row.operations[0].op='different',f=>f.row.expectedRevision='stale']){
 const f=fixture();alter(f);await assert.rejects(f.submit());assert.equal(f.mutations,0);assert.equal(await f.review(),null);rejected++;
}
for(const alter of [f=>f.ack.deleted=false,f=>f.ack.durable=false,f=>f.ack.draftId='other',
 f=>f.ack.rekorUuid=f.draft.rekorUuid,f=>f.ack.rekorLogIndex=799]){
 const f=fixture();alter(f);await assert.rejects(f.submit());assert.equal(f.mutations,1);assert.equal(await f.review(),null);rejected++;
}
for(const alter of [f=>f.ledger.drafts.push(f.draft),f=>f.row.operations.pop(),f=>f.row.status='superseded',f=>f.rows=[]]){
 const f=fixture();await f.submit();alter(f);assert.equal((await f.review()).pass,false);assert.equal(f.mutations,1);rejected++;
}
const ns='uor://uor/containers';
const doc={_type:'https://in-toto.io/Statement/v1',predicateType:'https://uor.foundation/predicates/release-candidate/v1',
 predicate:{...good.statement,namespace:ns,type:'uor.graph.delta-candidate.v1'},
 subject:[ns,ns+'/release/'+good.statement.releaseKappa].map(name=>({name,digest:{sha256:'d'.repeat(64)}}))};
assert.equal(good.api.graphPredicate(doc,good.statement),doc.predicate);
for(const mutate of [d=>d.subject.reverse(),d=>d.subject[0].digest.sha256='bad',d=>d.predicate.namespace='other',
 d=>d.predicate.expectedRevision='stale',d=>d.predicate.operations=[],d=>d.predicateType='other',d=>d.predicate.stagedArtifacts=[{}]]){
 const d=structuredClone(doc);mutate(d);assert.throws(()=>good.api.graphPredicate(d,good.statement));rejected++;
}
console.log('SCM refused '+rejected+' altered statements, drafts, acknowledgments or queue records.');
