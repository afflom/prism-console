import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {driverRegister} from '../verifier/driver-register.mjs';
import {capacity} from './plan-capacity.mjs';
import {bootstrap,define,edits} from './policy-inputs.mjs';
import {policyPins,reviewPolicy} from '../verifier/policy.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>readFileSync('build/policy-'+name);
const doc=name=>JSON.parse(read(name+'.json'));
const {observations}=doc('review'),[installation,first,second]=observations;
assert.equal(installation.bundle,bootstrap);
assert.equal(sha(read('seed.json')),bootstrap);
assert.equal(second.bundle,sha(read('child.json')));
const report=doc('inspection');
assert.ok(report.built.byteIdentical&&report.assets===42&&report.reviewSubjectBlake3===second.subject);
for(const id of ['loop','portable-loop']){
 const rows=observations.map(o=>[o.label,o.bundle,o.kernel,o.source].join(' '));
 rows.push('Restored '+second.bundle);
 if(id==='loop')rows.push('Direct '+second.bundle);
 assert.deepEqual(read(id+'.log').toString().trim().split('\n'),rows);
}
const prior=readFileSync('build/range-rows-seed.json');
assert.equal(sha(prior),'ca430c7c7077c08ac757d62535862ffc075f0d56e810282712ad64a77573700b');
const bundles=[JSON.parse(prior),doc('seed'),doc('child')];
const models=id=>bundles.map(b=>JSON.parse(b.assets['/artifacts/prism-'+id+'.json'].bodyText));
const [previous,installed,final]=models('workspace-source');
const [before,base,after]=models('runtime-library');
const equal=(a,b,label)=>assert.equal(sha(JSON.stringify(a)),sha(JSON.stringify(b)),label);
equal(base,after,'Changed host or compiler bindings after edit');
equal(installed.runtime,final.runtime,'Changed service definitions after edit');
const approved=reviewPolicy(bootstrap,edits,installed.graph.authoring.contracts);
assert.deepEqual(final.graph.authoring.contracts,approved);
installed.graph.authoring.contracts=approved;
equal(installed,final,'Changed source outside authorized contract');
for(const [k,pin] of Object.entries(policyPins)){
 const name='compiler.'+k;
 const row=before.kernel.functions.find(f=>f.service===name);
 row.layouts=[pin];
 previous.runtime.services[name]=installed.runtime.services[name];
}
equal(before.kernel,base.kernel,'Unexpected installer layout change');
equal(previous.runtime,installed.runtime,'Unexpected installer service change');
before.drivers.controller[4]=base.drivers.controller[4];
equal(before,base,'Unexpected adapter change');
const register=driverRegister(bundles[2]);
for(const group of ['issuerBindings','browserBindings'])
 assert.equal(register.definitions.filter(x=>x.id===group+'.recoveredPrivatePart').length,1);
const baseline=doc('seed-recovery-native'),native=doc('child-recovery-native'),portable=doc('child-recovery-portable');
assert.deepEqual({...native,engine:'portable'},portable);
for(const [row,digest,large] of [[baseline,bootstrap,true],[native,second.bundle,false]]){
 assert.equal(row.bootstrap,digest);
 assert.deepEqual(row.results,[{chunkCount:64,allowed:true},{chunkCount:65,allowed:large}]);
 assert.deepEqual([row.entryReads,row.recoveryWrites,row.mutations,row.refused.length],[1,0,44,19]);
}
const {graph,parts,recordChanges,relationChanges,impossibleHandoffRefused}=doc('native');
assert.ok(impossibleHandoffRefused&&graph.allPassed&&graph.replay.matched&&graph.plantedDefectsCaught===52);
assert.equal(graph.releaseReady,false);
assert.equal(graph.reviewSubjectBlake3,second.subject);
const refusals=graph.standards.contradictions;
assert.deepEqual(refusals.map(x=>x.code),['UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN','UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',
 'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
const publisher=JSON.parse(readFileSync('../current/build/publisher-check.json'));
assert.equal(publisher.workspace.revision,report.parent);
for(const b of bundles)assert.equal(sha(b.assets[publisher.path].bodyText),publisher.assetSha256);
const {preview,applied}=doc('browser');
assert.deepEqual(preview.operations,[define]);assert.deepEqual(applied.operations,edits);
assert.equal(preview.kernel,first.kernel);assert.equal(applied.kernel,second.kernel);
assert.ok(read('restart.log').toString().includes('reopened by reference and regenerated '+second.bundle));
const boundary=doc('boundary');
const alternate=JSON.parse(read('alternate.log'));
assert.ok(alternate.byteIdentical&&alternate.assets===42&&!alternate.authorized&&!alternate.releaseReady);
assert.ok(!observations.some(o=>o.bundle===alternate.bundle||o.subject===alternate.subject));
const {before:old,during,after:restored,portable:other}=doc('rollout');
assert.deepEqual(old,restored);assert.equal(old.version,'1.51.0');
assert.deepEqual(other,{before:old,during,after:restored});
assert.equal(during.bundle,second.bundle);assert.equal(during.kernel,second.kernel);
assert.equal(during.executed,81);
assert.deepEqual(during.refusals,refusals.map(x=>x.code));
const summary={offlineTransitions:during.executed,restored:old.bundle,alternate,scope:'Offline build, Chromium, simulated directory and private ledger. Native graph replay. Both engines compiled both revisions and tested the edited receipt policy.',
 installation,first,second,capacity:capacity(read('child.json')),remainingBytes:8388607-second.bytes,
 generated:boundary.generated,assets:report.assets,host:boundary.modules.map(m=>({path:m.path,libraryOrMixed:m.rows.reduce((n,r)=>n+r.library+r.mixed,0)})),
 recovery:{...native,engine:'both'},handoff:{parts,recordChanges,relationChanges,impossibleHandoffRefused},
 defectsCaught:graph.plantedDefectsCaught,refusals,releaseReady:false};
assert.ok(summary.remainingBytes>0);
writeFileSync('build/policy-summary.json',JSON.stringify(summary,null,2)+'\n');
console.log('Verified private limit edit',second.bundle,'Release held.');
