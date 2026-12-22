import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {bootstrap,define,apply,profile} from './contracts-inputs.mjs';
import {reviewedChild} from './replay-inputs.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const b3=x=>'blake3:'+Buffer.from(blake3(x)).toString('hex');
const forms=profile==='forms';
const read=n=>readFileSync('build/'+profile+'-'+n,'utf8');
const doc=n=>JSON.parse(read(n+'.json'));
const review=doc('review'),inspection=doc('inspection'),abi=doc('abi'),flow=doc('flow'),browser=doc('browser');
const [first,child,last]=review.records;
const raw=read('child.json'),bundle=JSON.parse(raw);
const parent=readFileSync(forms?'build/contracts-seed.json':'build/replay-child.json');
const baseline=forms?'5a356d22e582ecfab07875a8bec155a9e6d0a288d09fcd8ebe2e9693b1d34c20':reviewedChild;
assert.equal(sha(parent),baseline);
assert.equal(sha(read('seed.json')),bootstrap);
assert.equal(first.bundle,bootstrap);
assert.equal(forms?abi.seed:abi.bootstrap,bootstrap);
assert.equal(sha(raw),last.bundle);
assert.equal(inspection.bundleSha256,last.bundle);
assert.equal(inspection.bundleBlake3,b3(Buffer.from(raw)));
assert.equal(inspection.reviewSubjectBlake3,last.subject);
assert.equal(inspection.source,last.source);
assert.equal(inspection.kernelSha256,last.kernel);
assert.equal(inspection.structuralChecksPassed,true);
assert.equal(inspection.built.byteIdentical,true);
assert.equal(inspection.assets,42);
assert.deepEqual(review.records.map(r=>r.label),['Installed','Child','Revision']);
for(const key of ['source','bundle','kernel','subject'])assert.equal(new Set(review.records.map(r=>r[key])).size,3);
const loop=read('loop.log').trim().split('\n');
for(const [observed,record,operations] of [[browser.preview,child,[define]],[browser.applied,last,[define,apply]]]){
 assert.deepEqual(observed.operations,operations);
 assert.equal(observed.source,record.source);
 assert.equal(observed.kernel,record.kernel);
 assert.ok(loop.includes([record.label,record.bundle,record.kernel].join(' ')));
}
assert.equal(browser.applied.bundle,inspection.bundleBlake3);
assert.ok(loop.includes('Restored '+last.bundle));
assert.deepEqual(read('restore.log').trim().split('\n'),['Unchanged','Rebuilt'].map(label=>label+' '+last.bundle+' INVALID_PART_SIZE'));
assert.ok(read('browser.log').includes('Private definition restored and applied '+last.bundle));
let testnet;
const engines=['native','portable'];
if(forms){
 const entry=(engine,key)=>JSON.parse(read(engine+'.log').split('\n').find(row=>row.startsWith(key+' ')).slice(key.length+1));
 const request=entry('native','Request'),report=entry('native','Observed');
 assert.deepEqual(report,entry('portable','Observed'));
 assert.ok(read('native.log').includes('Child '+last.bundle+' '+last.kernel));
 assert.deepEqual(request.revision.checkpoint.operations,[define,apply]);
 assert.equal(request.revision.expectedSource,first.source);
 const refs={sourceBlake3:last.source,kernelSha256:last.kernel,bundleBlake3:inspection.bundleBlake3,
   reviewSubjectBlake3:last.subject,checkpointBlake3:b3(Buffer.from(canonical(request.revision.checkpoint)))};
 for(const [name,digest] of Object.entries(refs)){
   assert.equal(request.revision[name],digest);
   assert.equal(report[name],digest);
 }
 assert.deepEqual(report.replay.evaluators,['installed','candidate']);
 assert.equal(report.replay.matched,true);
 assert.equal(report.allPassed,true);
 assert.equal(report.plantedDefectsCaught,52);
 assert.equal(report.releaseReady,false);
 assert.equal(report.standards.allPassed,false);
 testnet={graphPassed:report.allPassed,defects:report.plantedDefectsCaught,standardsPassed:report.standards.allPassed,replay:report.replay};
 assert.deepEqual(abi.results.map(x=>x.engine),engines);
 for(const job of abi.results){
   assert.equal(job.accepted,1599);
   assert.equal(job.refused,54);
   assert.equal(job.projections,675);
   assert.deepEqual(job.samples,{boolean:323,number:489,string:666});
   assert.equal(job.transitionChecks,81);
   assert.equal(job.fields,15);
   assert.equal(job.forms,45);
 }
 assert.deepEqual(abi.results[0],{...abi.results[1],engine:'native'});
 assert.ok(read('browser.log').includes('Projection labels and unchanged transition guidance verified'));
 const script=bundle.assets['/manager-app.js'].bodyText;
 const start=script.indexOf('async function editWorkspace(');
 const editor=script.slice(start,script.indexOf('function requireMatch',start));
 assert.ok(start>0&&editor.includes("op:'submitForm'"));
 for(const old of ['function transitionEdit(','function projectionEdit(','function typedInput(','JSON.parse(template)'])assert.ok(!script.includes(old));
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const ui=source.models['/artifacts/console-ui-model.json'];
 const config=ui.configuration.authoring;
 assert.ok(bundle.assets['/index.html'].bodyText.includes(JSON.stringify(config)));
 assert.equal(Object.keys(source.graph.authoring.forms).length,45);
 assert.equal(Object.keys(source.runtime.services).length,727);
 assert.equal(inspection.built.projections,727);
}else assert.deepEqual(abi.results,engines.map(engine=>({engine,refusals:38,limit:16,applied:[6,6],invalid:'INVALID_FLOW_POLICY_VALUE'})));
assert.deepEqual(flow.trials,[[first,4,8],[last,6,6]].flatMap(([r,credits,maximum])=>engines.map(engine=>({
 bundle:r.bundle,engine,credits,maximum,dispatched:Array.from({length:credits},(_,n)=>'task'+n)
}))));
const current=boundary(bundle),previous=boundary(JSON.parse(parent));
assert.deepEqual(current.abi,previous.abi);
assert.equal(current.generated,forms?821:819);
assert.deepEqual(current.inherited,[]);
const prior=JSON.parse(readFileSync('../current/build/publisher-check.json'));
assert.equal(inspection.parent,prior.workspace.revision);
assert.equal(sha(bundle.assets[prior.path].bodyText),prior.assetSha256);
assert.equal(prior.result.admissionPassed,false);
for(const x of [flow,review,inspection])assert.equal(x.releaseReady,false);
if(forms){
 const counts=result=>result.modules.map(m=>m.rows.reduce((n,r)=>n+r.library+r.mixed,0));
 assert.deepEqual(counts(previous),[532,191]);
 assert.deepEqual(counts(current),[528,191]);
 assert.equal(current.modules[1].sha256,previous.modules[1].sha256);
 writeFileSync('build/forms-boundary.json',JSON.stringify(current,null,2)+'\n');
}
const summary={scope:'Offline credit policy edits, two engines and a private Chromium fixture',
 baseline,installed:bootstrap,child:child.bundle,revision:last.bundle,subject:last.subject,
 kernel:last.kernel,interface:current.interfaceSha256,generated:current.generated,assets:inspection.assets,
 drivers:current.modules.map(m=>({path:m.path,libraryOrMixed:m.rows.reduce((n,r)=>n+r.library+r.mixed,0)})),
 ...(forms?{testnet,conversion:abi.results,services:inspection.built.projections}:{}),
 edits:browser.applied.operations,engines,dispatched:{before:4,after:6},refusalsPerEngine:abi.results[0].refusals??abi.results[0].refused,
 failedSecondTarget:'INVALID_PART_SIZE',previousPublisherRefusal:prior.result.contradictions[0].code,
 unresolved:inspection.unresolved,missingEvidence:inspection.missingEvidence,releaseReady:false};
writeFileSync('build/'+profile+'-summary.json',JSON.stringify(summary,null,2)+'\n');
console.log(last.bundle,summary.drivers,'held');
