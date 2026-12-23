// Combine the review records. Then alter each kind of observation and confirm
// that the verifier refuses it. The alterations run against both origins of the
// standards report. The origin that this record lacks is synthetic, is used only
// for these checks and is never saved. With --record FILE, judge a saved record
// again. Its observations stay as they were and only the review is replaced.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {reviewIndependentReview} from '../verifier/independent-review.mjs';
import {reviewSessions} from '../verifier/publisher-review.mjs';
import {ledger,load,syntheticLedger} from './independent-review-session.mjs';
const args=process.argv.slice(2),at=args.indexOf('--record'),saved=at<0?undefined:args.splice(at,2)[1];
assert.ok(at<0||saved&&args[0],'Usage: independent-review-report.mjs [TARGET] or TARGET --record FILE');
const collect=()=>({type:'prism.independent-review.v1',environment:'fixture',scope:'Disposable accounts, keys and in-memory ledger. No publisher was contacted.',node:process.version,
 generations:['lineage','successor'].map(load),evidence:load('evidence'),refusals:['build','distribution','assembler','evidence'].flatMap(group=>load('refusals-'+group))});
const {review:previous,...record}=saved?JSON.parse(readFileSync(saved)):collect();
const review=reviewIndependentReview(record),mutationsCaught={},zero='0'.repeat(64);
const recorded={source:'synthetic',sha256:zero},actual=record.evidence.origin;
const origins={recorded:{standards:'recorded',freshStandardsObservation:false,recorded},observed:{standards:'observed',freshStandardsObservation:true},[actual.standards]:actual};
const relabeled={
 recorded:{
  'recorded standards called fresh':r=>{r.evidence.origin.freshStandardsObservation=true},
  'recorded standards called observed':r=>{Object.assign(r.evidence.origin,{standards:'observed',freshStandardsObservation:true})},
  'recorded standards without a source':r=>{delete r.evidence.origin.recorded.source}
 },
 observed:{
  'observed standards called recorded':r=>{r.evidence.origin.standards='recorded'},
  'observed standards not called fresh':r=>{r.evidence.origin.freshStandardsObservation=false},
  'observed standards from a recorded source':r=>{r.evidence.origin.recorded=recorded}
 }
};
const alterations={
 'returned bytes differ':r=>{r.generations[0].returnedSha256=zero},
 'asset missing':r=>{r.generations[1].assets.pop()},
 'packaged assembler used':r=>{r.generations[1].assembler.packagedCopy=true},
 'another assembler':r=>{r.generations[0].assembler.sha256=zero},
 'successor names another root':r=>{r.generations[1].trustedRoot=zero},
 'successor has another parent':r=>{r.generations[1].baseSource='blake3:'+zero},
 'lineage for another build':r=>{r.generations[0].savedLineage.installation=zero},
 'reviewer had local files':r=>{r.generations[1].workingDirectoryFiles=1},
 'reviewer wrote during the successor review':r=>{r.generations[1].ledgerWrites=1},
 'reviewer called another action':r=>{r.generations[1].trace.put=1},
 'Testnet did not compile':r=>{delete r.generations[1].trace.run_testnet},
 'head not reconfirmed':r=>{r.generations[1].testnet.reconfirmed.head=zero.slice(48)},
 'manager compiled the successor':r=>{r.generations[1].testnet.compiler.sha256=r.generations[0].bundleSha256},
 'access key signed':r=>{r.evidence.signer.key=r.evidence.signer.accessKey},
 'reopen missing':r=>{r.evidence.steps.pop()},
 'reopen wrote':r=>{r.evidence.steps[3].ledgerWrites=1},
 'signature not verified':r=>{r.evidence.reopened.signatureVerified=false},
 'signature covers another build':r=>{r.evidence.reopened.bundleSha256=zero},
 'failed capability hidden':r=>{r.evidence.reopened.capabilities.failed=[]},
 'fixture called publisher':r=>{r.environment='publisher'},
 'refusal missing':r=>{r.refusals.pop()},
 'refusal renamed':r=>{r.refusals[0].kind='untrusted signer'},
 'refused input was written':r=>{r.refusals[0].ledgerWrites=1},
 'claimed release':r=>{r.evidence.reopened.releaseReady=true}
};
for(const [kind,origin] of Object.entries(origins)){
 const base=structuredClone(record);base.evidence.origin=structuredClone(origin);
 assert.equal(reviewIndependentReview(base).freshStandardsObservation,kind==='observed');
 mutationsCaught[kind]=[];
 for(const [name,change] of Object.entries({...alterations,...relabeled[kind]})){
  const copy=structuredClone(base);change(copy);
  assert.notDeepStrictEqual(copy,base,'Nothing changed: '+name);
  assert.throws(()=>reviewIndependentReview(copy),assert.AssertionError,name);mutationsCaught[kind].push(name);
 }
}
// The stages observed a ledger in every reviewer session. In a fixture that ledger
// is made up, so the sessions are checked and printed but never enter the record.
if(!saved){
 const sessions=['lineage','evidence','reopen','successor'].flatMap(stage=>load(stage+'-session').sessions);
 const check=rows=>reviewSessions(rows,record.generations,ledger.ledgerSha256);check(sessions);
 for(const [name,change] of Object.entries({
  'session missing':rows=>{rows.pop()},
  'another ledger':rows=>{rows[3].ledgerSha256=zero},
  'another installation':rows=>{rows[5].installation=rows[0].installation},
  'no response':rows=>{rows[4].responses=0}
 })){const rows=structuredClone(sessions);change(rows);assert.throws(()=>check(rows),assert.AssertionError,name)}
 console.log('Observed the',syntheticLedger?'synthetic':'named','ledger on every response:',sessions.map(s=>s.step+' '+s.responses).join(', ')+'.');
}
const target=args[0]??'build/independent-review-report.json';
writeFileSync(target,JSON.stringify({...record,review:{...review,mutationsCaught}},null,1)+'\n');
console.log('Reviewed two generations and',review.refusals,'refusals, then refused',Object.entries(mutationsCaught).map(([kind,names])=>names.length+' altered records with '+kind+' standards').join(' and ')+'.');
