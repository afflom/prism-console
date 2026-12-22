// Mutation check: the verifier must report or refuse each altered record.
import fs from 'node:fs';
const [bundle,recordPath]=process.argv.slice(2);
const {reviewAdmissionParity}=await import('../verifier/admission-parity.mjs');
const raw=fs.readFileSync(bundle,'utf8'),good=JSON.parse(fs.readFileSync(recordPath));delete good.review;
const base=reviewAdmissionParity(raw,structuredClone(good)).open.length;
const row=(r,n)=>r.engines[0].cases.find(c=>c.case===n);
const mutations={
 'input digest changed':r=>row(r,'empty-console-concern').inputSha256='0'.repeat(64),
 'other bundle':r=>r.bundleSha256='0'.repeat(64),
 'evaluator differs in one case':r=>row(r,'unknown-pattern').evaluator.ruleTableKappa='blake3:00',
 'submission drops a code':r=>row(r,'unknown-pattern-not-implemented').submission.codes.pop(),
 'store drops a code':r=>row(r,'unknown-pattern-not-implemented').store.readBack.codes.pop(),
 'store admits empty concern':r=>{const s=row(r,'empty-console-concern').store;s.readBack.admissible=true;s.readBack.codes=[]},
 'rejected case writes at submit':r=>row(r,'empty-console-concern').submission.writes=1,
 'rejected case applied':r=>{const s=row(r,'known-pattern-not-implemented').store;s.applied=true;s.state.after.revision='x'},
 'rejected case kernel write at store':r=>row(r,'empty-console-concern').store.kernelWrites=1,
 'signable payload for rejected case':r=>row(r,'unknown-pattern').signing.payloadIssued=true,
 'preparation succeeds for rejected case':r=>row(r,'empty-console-concern').preparation.prism_prepare_release_delta.prepared=true,
 'control not applied':r=>row(r,'valid-control').store.applied=false,
 'bare URI validated':r=>r.engines[0].inputs.bareUriValidation.ok=true,
 'creation broken':r=>r.engines[0].inputs.explicitCreation.ok=false,
 'draft signable':r=>r.engines[0].inputs.diagnosticDraft.signingStatus=200,
 'draft changes revision':r=>r.engines[0].inputs.diagnosticDraft.state.after.revision='x',
 'named case removed':r=>r.engines[0].cases.splice(0,1),
 'portable engine removed':r=>r.engines.pop()
};
let caught=0;
for(const [name,change] of Object.entries(mutations)){
 const copy=structuredClone(good);change(copy);
 let outcome;
 try{const n=reviewAdmissionParity(raw,copy).open.length;outcome=n>base?'reported':'MISSED';}catch(e){outcome='refused'}
 if(outcome!=='MISSED')caught++;
 console.log(outcome.padEnd(9),name);
}
console.log(caught+'/'+Object.keys(mutations).length+' mutations caught; baseline open '+base);
if(caught!==Object.keys(mutations).length)process.exit(1);
