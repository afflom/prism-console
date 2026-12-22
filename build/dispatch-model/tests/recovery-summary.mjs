import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {driverRegister} from '../verifier/driver-register.mjs';
import {capacity} from './plan-capacity.mjs';
import {bootstrap,define} from './recovery-inputs.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=file=>readFileSync('build/recovery-'+file);
const doc=id=>JSON.parse(read(id+'.json'));
const parent=readFileSync('build/records-child.json');
assert.equal(sha(parent),'7db7692b9acdd14fdf912c598bc8ec9fdb2ae268eb878cdc63e35a43157efa94');
const seed=doc('seed'),last=doc('child'),prior=JSON.parse(parent);
const {observations}=doc('review'),[installation,first,second]=observations;
assert.equal(sha(read('seed.json')),bootstrap);
assert.equal(installation.bundle,bootstrap);
assert.equal(second.bundle,sha(read('child.json')));
assert.equal(doc('inspection').built.byteIdentical,true);
for(const id of ['loop','portable-loop']){
 const rows=observations.map(o=>[o.label,o.bundle,o.kernel,o.source].join(' '));
 rows.push('Restored '+second.bundle);
 if(id==='loop')rows.push('Direct '+second.bundle);
 assert.deepEqual(read(id+'.log').toString().trim().split('\n'),rows);
}
const model=(b,n)=>JSON.parse(b.assets['/artifacts/prism-'+n+'.json'].bodyText);
const [lib,upgrade]=[prior,seed].map(b=>model(b,'runtime-library'));
const [src,next]=[prior,seed].map(b=>model(b,'workspace-source'));
for(const [index,name] of [[602,'agent.workspace'],[629,'agent.permit'],[762,'response.open'],[773,'compiler.driverModule']]){
 const old=lib.kernel.functions[index];
 assert.equal(old.service,name);
 old.layouts=upgrade.kernel.functions[index].layouts;
 src.runtime.services[name]=next.runtime.services[name];
}
lib.drivers.controller[4]=upgrade.drivers.controller[4];
lib.drivers.edgeHost[3]=upgrade.drivers.edgeHost[3];
assert.ok(JSON.stringify(lib)===JSON.stringify(upgrade),'Unrelated host changes');
src.library=next.library;
const ui='/artifacts/console-ui-model.json';
const key='workspace-recovery';
const changed=next.models[ui];
assert.equal(changed.elementBindings[key].opm,'ResumeUpload->PrivateReceipt');
delete changed.elementBindings[key];
assert.deepEqual(changed.interactionFlows.workspace.steps[0].args.pop(),{field:key,fallback:''});
let count=0;
function clean(x){
 if(!x||typeof x!=='object')return;
 if(x.children?.some?.(y=>y.attributes?.id==='workspace-handoff')){
   const [field]=x.children.splice(-2,1);
   assert.equal(field.children[1].control,key);count++;
 }
 for(const y of Object.values(x))clean(y);
}
clean(changed.document);assert.equal(count,1);
const draft=m=>m.models['/mcp-manifest.json'].tools.find(t=>t.name==='prism_workspace_draft');
assert.equal(draft(next).inputSchema.properties.action.enum.pop(),'resume_artifact');
assert.equal(draft(next).inputSchema.allOf.pop().if.properties.action.const,'resume_artifact');
draft(next).description=draft(src).description;
assert.ok(JSON.stringify(src)===JSON.stringify(next),'Unexpected source changes');
const before=boundary(prior),after=boundary(last);
assert.deepEqual(after,doc('boundary'));
assert.deepEqual(before.abi,after.abi);
assert.deepEqual(after.inherited,[]);
const register=driverRegister(last);
assert.equal(register.definitions.length,163);
for(const group of ['issuerBindings','browserBindings']){
 assert.equal(register.definitions.filter(x=>x.id===group+'.recoveredPrivatePart').length,1);
}
writeFileSync('build/recovery-register.json',JSON.stringify(register,null,2)+'\n');
const native=doc('native'),portable=doc('portable');
assert.equal(native.bootstrap,bootstrap);
assert.deepEqual({...native,engine:'portable'},portable);
assert.equal(native.recoveryWrites,0);
assert.deepEqual([native.mutations,native.refused.length,native.journalRefusals,native.browserReadRefusals],[44,19,7,8]);
const browser=doc('handoff'),handoff=browser.observations[1],graph=browser.replay.observation;
assert.equal(browser.bundleSha256,bootstrap);
assert.deepEqual(handoff.edit.operations,[define]);
assert.equal(handoff.edit.source,first.source);
assert.equal(handoff.edit.kernel,first.kernel);
assert.equal(handoff.edit.bundle,graph.bundleBlake3);
assert.equal(graph.reviewSubjectBlake3,first.subject);
assert.equal(browser.reviewed[1].subject,first.subject);
assert.deepEqual(browser.reviewed[1],browser.reviewed[2]);
assert.deepEqual(browser.recovery,{lost:true,resumed:handoff.records.slice(0,3)});
assert.equal(handoff.posts,handoff.records.length+1);
assert.equal(new Set(handoff.records).size,handoff.records.length);
assert.match(handoff.refusal,/digest mismatch/);
assert.match(handoff.hold,/Independent verification pending/);
assert.deepEqual(browser.diagnostics.map(x=>x.pass),[true,false]);
assert.ok(graph.replay.matched&&graph.allPassed&&graph.plantedDefectsCaught===52);
assert.equal(graph.releaseReady,false);
const refusals=graph.standards.contradictions;
assert.deepEqual(refusals.map(x=>x.code),['UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN','UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',
 'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
const publisher=JSON.parse(readFileSync('../current/build/publisher-check.json'));
assert.equal(publisher.workspace.revision,doc('inspection').parent);
for(const b of [seed,last])assert.equal(sha(b.assets[publisher.path].bodyText),publisher.assetSha256);
const summary={scope:'Isolated browser and simulated publisher. Recovery probes use the installation. Browser review covers the first edit. Both engines reproduce both edits.',
 installation,first,second,capacity:capacity(read('child.json')),remainingBytes:8388607-second.bytes,
 generated:after.generated,assets:doc('inspection').assets,host:after.modules.map(m=>({path:m.path,libraryOrMixed:m.rows.reduce((n,r)=>n+r.library+r.mixed,0)})),
 recovery:{...native,engine:'both',recovered:browser.recovery.resumed.length,parts:handoff.records.length,posts:handoff.posts},
 defectsCaught:graph.plantedDefectsCaught,refusals,releaseReady:false};
assert.ok(summary.remainingBytes>0);
writeFileSync('build/recovery-summary.json',JSON.stringify(summary,null,2)+'\n');
console.log('Interruption recovery verified on the isolated installation. Release held.',second.bundle);
