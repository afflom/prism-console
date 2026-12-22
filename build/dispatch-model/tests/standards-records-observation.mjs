import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {identify} from '../verifier/subject.mjs';
import {assembleComponent} from '../verifier/component.mjs';
import {compareStandardsObservation,standardsRows,witnessPolicy} from '../verifier/evidence-binding.mjs';
import {challengeAttachment} from './protocol-attachment.mjs';
const args=process.argv.slice(2),workspace=args[0]==='--workspace';
const profile=args.includes('--testnet-receipts')?'testnet-receipts':'standards-records';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const readJson=path=>JSON.parse(readFileSync(path));
if(workspace)assert.ok(args.length>=3,'Usage: --workspace REVIEWED_BASE CANDIDATE [--edits REVIEWED_EDITS]...');
const raw=readFileSync(workspace?args[2]:'build/'+profile+'-seed.json','utf8'),bundle=JSON.parse(raw);
const installation=sha(raw);
const directory=workspace?'build/workspace-probes/'+installation:'build/'+profile+'-probes';
if(workspace){
 const {readReviewedEdits,reviewWorkspaceObservation}=await import('../verifier/workspace-observation.mjs');
 const flags=args.slice(3),edits=readReviewedEdits(flags);
 assert.deepEqual(flags,[],'Unexpected workspace observation arguments');
 const assembly=reviewWorkspaceObservation(readFileSync(args[1]),readFileSync('build/factor-seed.json'),
   edits,raw);
 assert.deepEqual(assembly,readJson(directory+'/workspace-review.json'));
}else{
 const pin=await import('./'+profile+'-inputs.mjs');
 assert.equal(installation,pin.installation);
}
const get=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
const component=assembleComponent(get('prism-runtime-library').kernel,get('prism-workspace-source'),Buffer.from(bundle.wasmBase64,'base64'));
const binding={reviewed:identify(raw,component),reviewedBundleSha256:installation};
const archived=challengeAttachment(raw,component,binding.reviewed);
const catalog=get('standards-catalog');
const report=readJson(directory+'/standards-report.json');
// Exercise the attachment comparison in memory. Only observations are written.
const policy=witnessPolicy(bundle.assets);
const rows=standardsRows(report,catalog,policy);
const witness={type:'uor.standards-conformance-witness.v1',conformanceLevel:'full',allPassed:true,
 verifiedCount:rows.length,verifications:rows};
const check=(w,r)=>compareStandardsObservation(w,catalog,binding,r,policy);
check(witness,report);
const faults={
 wrongBuild:r=>r.bundleSha256='different',wrongSubject:r=>r.reviewSubjectBlake3='different',
 wrongEngine:r=>r.engines[1].engine='native',wrongParity:r=>r.engines[1].recordsDigest='different',
 missingResult:r=>r.records.pop(),wrongArtifact:r=>r.records[0].artifactKappa=r.records[1].artifactKappa,
 incorrectOutcome:r=>r.records[0].tests[0].accepted=false,incomplete:r=>r.unverified.push(r.records[0].standardId)
};
for(const [name,mutate] of Object.entries(faults)){
 const copy=structuredClone(report);mutate(copy);assert.throws(()=>check(witness,copy),undefined,name);
}
for(const [key,value] of Object.entries({passedChecks:1001,negativeChecks:1001,validatorVersion:'wrong',artifactPath:'/wrong'})){
 const copy=structuredClone(witness);copy.verifications[0][key]=value;
 assert.throws(()=>check(copy,report),undefined,key);
}
writeFileSync(workspace?directory+'/observation.json':'build/'+profile+'-observation.json',JSON.stringify({bundleSha256:installation,
 reviewSubjectBlake3:binding.reviewed.reviewSubjectBlake3,profiles:rows.length,engines:report.engines.map(e=>({engine:e.engine,positive:e.positive,negative:e.negative})),
 historicalAttachmentChecks:archived.rejected,observationFaults:Object.keys(faults),documentFaults:['passedChecks','negativeChecks','validatorVersion','artifactPath'],releaseReady:false},null,2)+'\n');
