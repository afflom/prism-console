// Independent review of an admission-parity record. It recomputes every input
// digest, takes the public preview verdict as the reference for each case and
// reports each boundary that answers differently. It never repairs a record:
// a difference is listed under `open` and the affected acceptance item is
// reported as not met.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const same=(left,right)=>JSON.stringify(left)===JSON.stringify(right);
const rejects=['empty-console-concern','unknown-pattern-not-implemented'];

export function reviewAdmissionParity(raw,record){
 assert.equal(typeof raw,'string');
 const bundle=JSON.parse(raw);
 assert.equal(record.type,'prism.admission-parity.v1');
 assert.equal(record.bundleSha256,sha(raw),'record names this bundle');
 const kernelSha256=sha(Buffer.from(bundle.wasmBase64,'base64'));
 assert.equal(bundle.manifest.sha256,kernelSha256,'manifest names the kernel bytes');
 assert.deepEqual(record.engines.map(entry=>entry.engine),['native','portable']);
 const open=[],table=[];
 const differ=(item,engine,name,boundary,expected,actual)=>open.push({item,engine,case:name,boundary,expected,actual});
 let evaluator=null;
 for(const {engine,inputs,cases} of record.engines){
  for(const name of rejects)assert.ok(cases.some(row=>row.case===name&&row.expect==='reject'),name+' is present');
  assert.equal(cases.filter(row=>row.expect==='admit').length,1,'one valid control');
  for(const row of cases){
   assert.equal(row.inputSha256,sha(canonical(row.operations)),'input digest');
   assert.equal(row.evaluator.kernelSha256,kernelSha256,'verdict names the kernel bytes');
   evaluator??=row.evaluator;
   assert.deepEqual(row.evaluator,evaluator,'one pinned evaluator for every case and engine');
   const reference=row.preview.evaluateGraphDelta.codes;
   const reject=row.expect==='reject';
   assert.equal(row.preview.evaluateGraphDelta.admissible,!reject,'preview verdict for '+row.case);
   assert.equal(reference.length>0,reject);
   const surfaces=[['preview/prism_verify_testnet',row.preview.prism_verify_testnet.codes],['preview/prism_mutate',row.preview.prism_mutate.codes],
     ['preparation/prepareGraphDeltaStatement',row.preparation.prepareGraphDeltaStatement.codes],
     ['preparation/prism_prepare_release_delta',row.preparation.prism_prepare_release_delta.codes],
     ['submission/submitGraphDelta',row.submission.codes],['store/readBack',row.store.readBack?.codes??null]];
   for(const [boundary,actual] of surfaces)if(!same(actual,reference))differ(2,engine,row.case,boundary,reference,actual);
   if(reject){
    if(row.preview.prism_verify_testnet.admissible!==false)differ(1,engine,row.case,'preview/prism_verify_testnet','rejected','admissible');
    if(row.preview.prism_mutate.admissible!==false)differ(1,engine,row.case,'preview/prism_mutate','rejected','admissible');
    for(const [tool,answer] of Object.entries(row.preparation))if(answer.prepared)differ(1,engine,row.case,'preparation/'+tool,'refused','prepared');
    if(row.signing.payloadIssued)differ(2,engine,row.case,'signing','no signable payload','payload issued');
    if(row.entryWrites!==0||row.entryState.proposals!==0||!same(row.entryState.before,row.entryState.after))differ(3,engine,row.case,'preview and preparation','no write, no proposal, same revision',row.entryState);
    if(row.submission.admitted)differ(1,engine,row.case,'submission/submitGraphDelta','rejected','admitted');
    if(row.submission.writes!==0||row.submission.proposals!==0||!same(row.submission.state,row.entryState.before))
     differ(3,engine,row.case,'submission/submitGraphDelta','no write, no proposal, same revision',{writes:row.submission.writes,proposals:row.submission.proposals});
    if(row.store.readBack?.admissible!==false)differ(2,engine,row.case,'store/readBack verdict','rejected','admissible');
    if(row.store.approvalOffered)differ(2,engine,row.case,'store/approval statement','not offered','offered');
    if(row.store.approval)differ(3,engine,row.case,'store/approval','refused','accepted');
    if(row.store.kernelWrites!==0)differ(3,engine,row.case,'store/ledger','no kernel write',{writes:row.store.kernelWrites,kinds:row.store.writeKinds});
    if(row.store.applied||row.store.promotion)differ(3,engine,row.case,'store/apply','active revision unchanged',row.store.state.after);
   }else{
    assert.equal(row.signing.payloadIssued,true,'control receives a signable payload');
    assert.equal(row.submission.admitted,true,'control is admitted at submission');
    assert.equal(row.submission.writes,1);
    assert.equal(row.store.approval&&row.store.promotion&&row.store.applied,true,'control is approved, promoted and applied');
    assert.equal(row.store.kernelWrites,2);
    assert.notEqual(row.store.state.after.revision,row.store.state.before.revision);
   }
   table.push({engine,case:row.case,inputSha256:row.inputSha256,previewCodes:reference,
     preparationCodes:row.preparation.prepareGraphDeltaStatement.codes,signablePayload:row.signing.payloadIssued,
     submissionCodes:row.submission.codes,submissionWrites:row.submission.writes,storeCodes:row.store.readBack?.codes??null,
     storeAdmissible:row.store.readBack?.admissible??null,storeKernelWrites:row.store.kernelWrites,storeApplied:row.store.applied});
  }
  // Raw-input boundaries: validation of a bare URI, explicit creation, diagnostic draft.
  if(inputs.bareUriValidation.ok!==false||inputs.bareUriValidation.templateGenerated||!inputs.bareUriValidation.codes.includes('VALIDATION_INPUT_MISSING'))
   differ(1,engine,'bare-uri','validate_completeness','refused with VALIDATION_INPUT_MISSING, no template',inputs.bareUriValidation);
  if(inputs.explicitCreation.ok!==true||!inputs.explicitCreation.templateGenerated||inputs.explicitCreation.facets<1)
   differ(1,engine,'bare-uri','create_prism_graph','explicit creation still works',inputs.explicitCreation);
  const draft=inputs.diagnosticDraft;
  assert.equal(draft.inputSha256,sha(canonical(record.engines[0].cases.find(row=>row.case==='unknown-pattern-not-implemented').operations)));
  if(draft.signingStatus<400||draft.approvalStatus<400)differ(2,engine,'diagnostic-draft','signing','draft is not signable',{signing:draft.signingStatus,approval:draft.approvalStatus});
  if(draft.proposals!==0||!same(draft.state.before,draft.state.after))differ(3,engine,'diagnostic-draft','state','no proposal, same revision',draft.state);
 }
 const met=item=>!open.some(entry=>entry.item===item);
 const draft=record.engines[0].inputs.diagnosticDraft;
 return {type:'prism.admission-parity-review.v1',recordConsistent:true,bundleSha256:record.bundleSha256,evaluator,
   items:{1:{met:met(1)},2:{met:met(2)},3:{met:met(3)}},open,
   notes:{draftLedgerWrites:draft.writes,draftWriteKinds:draft.writeKinds,draftSignable:false},table};
}
