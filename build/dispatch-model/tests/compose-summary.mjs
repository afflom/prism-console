import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {driverRegister} from '../verifier/driver-register.mjs';
import {capacity} from './plan-capacity.mjs';
const route=process.argv.includes('--route'),scoped=route?'route':process.argv.includes('--interface'),profile=route?'route':scoped?'interface':'compose';
const {bootstrap,define,edits}=await import('./'+profile+'-inputs.mjs');
import {installCompositions} from '../verifier/compose.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>readFileSync('build/'+profile+'-'+name);
const doc=name=>JSON.parse(read(name+'.json'));
const {observations}=doc('review'),[installation,first,second]=observations;
assert.equal(installation.bundle,bootstrap);
assert.equal(sha(read('seed.json')),bootstrap);
assert.equal(second.bundle,sha(read('child.json')));
const report=doc('inspection');
assert.equal(report.bundleSha256,second.bundle);
assert.equal(report.releaseReady,false);
assert.ok(report.built.byteIdentical&&report.assets===42&&report.reviewSubjectBlake3===second.subject);
for(const id of ['loop','portable-loop']){
 const rows=observations.map(o=>[o.label,o.bundle,o.kernel,o.source].join(' '));
 rows.push('Restored '+second.bundle);
 if(id==='loop')rows.push('Direct '+second.bundle);
 assert.deepEqual(read(id+'.log').toString().trim().split('\n'),rows);
}
const prior=readFileSync(route?'build/interface-seed.json':scoped?'build/compose-seed.json':'build/policy-child.json');
assert.equal(sha(prior),route?(await import('../verifier/interfaces.mjs')).interfaceSeed:scoped?'d8ff5e461cd0ab58af07240a2a4f24c20f0d7baa166ce403d040096e2f2adfcb':'ddc7b296629c243e19f2ca5bcf4d4df7c5f9f62c62f6b333cc97bb3d36369112');
const bundles=[JSON.parse(prior),doc('seed'),doc('child')];
const models=id=>bundles.map(b=>JSON.parse(b.assets['/artifacts/prism-'+id+'.json'].bodyText));
const [previous,installed,final]=models('workspace-source');
const [before,base,after]=models('runtime-library');
const equal=(a,b,label)=>assert.equal(sha(JSON.stringify(a)),sha(JSON.stringify(b)),label);
for(const k of route?[572,605,820,822,823]:scoped?[562,572,590,602,605,799,820,822,823]:[562,572,602,815,820]){
 const old=before.kernel.functions[k],name=old.service;
 assert.equal(name,base.kernel.functions[k].service);
 before.kernel.functions[k]=base.kernel.functions[k];
 previous.runtime.services[name]=installed.runtime.services[name];
}
if(!scoped)for(const k of [821,822,823]){
 const row=base.kernel.functions[k];
 before.kernel.functions.push(row);
 previous.runtime.services[row.service]=installed.runtime.services[row.service];
}
before.drivers.controller[4]=base.drivers.controller[4];
equal(before,base,'Unexpected installer change');
equal(previous.runtime,installed.runtime,'Unexpected service change');
installCompositions(installed,base,edits,scoped);
equal(base,after,'Unexpected host or binding change');
installed.library=final.library;
equal(installed,final,'Unexpected model change');
const register=driverRegister(bundles[2]);
for(const group of ['issuerBindings','browserBindings'])
 assert.equal(register.definitions.filter(x=>x.id===group+'.recoveredPrivatePart').length,1);
let evidence;
if(scoped){
 // Two upload comparisons share the index. Count predicates and input fields separately.
 for(const [group,[predicates,inputs]] of Object.entries({handoff:[7,7],pending:[3,3],saved:[1,1],upload:[7,8]})){
  const rows=register.definitions.filter(x=>x.id.startsWith('uploadChecks.'+group+'.'));
  assert.equal(rows.length,predicates,group);
  assert.equal(new Set(rows.flatMap(r=>r.references)).size,inputs,group);
 }
 let results;
 if(route){
  const effects=doc('effects');
  assert.deepEqual(effects,{observations:[
    {bundle:bootstrap,size:2,accepted:true},
    {bundle:second.bundle,size:1,accepted:true},
    {bundle:second.bundle,size:2,accepted:false,code:'PRIVATE_PREVIEW_RULE_FAILED'}],writes:0});
  const statements=doc('statements');
  assert.equal(statements.installation,bootstrap);
  assert.deepEqual(statements.engines,['native','portable']);
  assert.equal(statements.reviewed,3);assert.equal(statements.refused,27);
  results={effects,statements};
 }else{
  const mixed=doc('mixed'),review=doc('mixed-review');
  for(const [k,v] of Object.entries(review))assert.equal(mixed[k],v);
  assert.deepEqual([mixed.functions,mixed.assets,mixed.releaseReady],[828,42,false]);
  assert.deepEqual([mixed.draft,mixed.receipt,mixed.handoff],['PRIVATE_DRAFT_RULE_FAILED','PRIVATE_RECEIPT_RULE_FAILED','PRIVATE_MANIFEST_RULE_FAILED']);
  assert.ok(mixed.parts>0);
  results={mixed};
 }
 assert.equal(doc('native').mutatedGuardInputs,18);
 const capability=doc('capability');
 assert.equal(capability.bundleSha256,bootstrap);
 assert.equal(capability.kernelSha256,installation.kernel);
 assert.equal(capability.clientSha256,sha(readFileSync('tests/chatgpt-client.json')));
 assert.deepEqual(capability.engines.map(x=>x.engine),['native','portable']);
 assert.deepEqual(capability.engines[0].cases,capability.engines[1].cases);
 const {label,mcp,graphql}=capability.engines[0].cases[0];
 assert.equal(label,'client fixture');
 assert.deepEqual(mcp,graphql);
 assert.deepEqual([mcp.passed,mcp.checks.length,mcp.allPassed],[10,11,false]);
 const failed=mcp.checks.filter(x=>!x[1]).map(x=>x[0]);
 assert.deepEqual(failed,['runtime.accepted']);
 const {discovery}=await import('./interface-discovery.mjs');
 const authoring=discovery(bundles[1],route);
 const published=discovery(bundles[2],route);
 if(route){
   assert.equal(published.options,authoring.options+17);
   assert.equal(published.destinations[edits[1].value.scope],define.value.destination);
   results.published=published;
 }else assert.deepEqual(published,authoring);
 evidence={...results,authoring,mutatedGuardInputs:18,installationCapabilities:{passed:mcp.passed,total:mcp.checks.length,failed}};
}else{
 const baseline=doc('seed-recovery-native'),native=doc('child-recovery-native'),portable=doc('child-recovery-portable');
 assert.deepEqual({...native,engine:'portable'},portable);
 for(const [row,digest,large] of [[baseline,bootstrap,true],[native,second.bundle,false]]){
  assert.equal(row.bootstrap,digest);
  assert.deepEqual(row.results,[{chunkCount:15,allowed:true,reads:1},{chunkCount:16,allowed:large,reads:Number(large)}]);
  assert.deepEqual([row.entryReads,row.recoveryWrites,row.mutations,row.refused.length],[1,0,44,19]);
 }
 evidence={recovery:{...native,engine:'both'}};
}
const nativeReport=doc('native');
if(scoped)assert.deepEqual([nativeReport.installation,nativeReport.bundle,nativeReport.subject],[bootstrap,second.bundle,second.subject]);
const {graph,parts,recordChanges,relationChanges,impossibleHandoffRefused}=nativeReport;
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
assert.equal(preview.source,first.source);assert.equal(applied.source,second.source);
assert.equal(applied.bundle,report.bundleBlake3);
assert.ok(read('restart.log').toString().includes('reopened by reference and regenerated '+second.bundle));
const boundary=doc('boundary');
if(!scoped){
 const coverage=doc('coverage'),execution=doc('execution');
 assert.equal(coverage.bundle,execution.bundle);
 assert.deepEqual([coverage.functions,coverage.assets,coverage.definitions,coverage.operators,coverage.releaseReady],[836,42,12,9,false]);
 assert.deepEqual([execution.checked,execution.allowed,execution.denied],[25,10,15]);
 Object.assign(evidence,{coverage,execution});
}
assert.equal(boundary.generated,route?825:826);
assert.equal(boundary.interfaceSha256,JSON.parse(readFileSync('build/policy-boundary.json')).interfaceSha256);
const {before:old,during,after:restored,portable:other}=doc('rollout');
assert.equal(old.version,'1.51.0');assert.deepEqual(old,restored);
assert.deepEqual(other,{before:old,during,after:restored});
assert.equal(during.bundle,bootstrap);assert.equal(during.kernel,installation.kernel);
assert.equal(during.executed,81);
assert.deepEqual(during.refusals,refusals.map(x=>x.code));
const summary={offlineTransitions:during.executed,restored:old.bundle,...evidence,scope:route?'Offline build, Chromium, simulated directory and ledger. Both engines generated the new interface and bound rule. Native preview enforcement.':scoped?'Offline build, Chromium, simulated directory and private ledger. Both engines regenerated two revisions. Native checks exercised all three rule destinations.':'Offline build, Chromium, simulated directory and private ledger. Native graph replay. Both engines compiled both revisions and tested the edited receipt policy.',
 installation,first,second,developmentBase:bootstrap,available:8388607-installation.bytes,capacity:capacity(read('child.json')),remainingBytes:8388607-second.bytes,
 generated:boundary.generated,assets:report.assets,host:boundary.modules.map(m=>({path:m.path,libraryOrMixed:m.rows.reduce((n,r)=>n+r.library+r.mixed,0)})),
 handoff:{parts,recordChanges,relationChanges,impossibleHandoffRefused},
 defectsCaught:graph.plantedDefectsCaught,refusals,releaseReady:false};
assert.ok(summary.remainingBytes>0);
writeFileSync('build/'+profile+'-summary.json',JSON.stringify(summary,null,2)+'\n');
console.log('Verified typed compiler graph',second.bundle,'Release held.');
