// Match development observations to the exact bytes. No publisher operations.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {bootstrap,edits} from './measure-inputs.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=name=>readFileSync('build/measure-'+name,'utf8');
const json=name=>JSON.parse(read(name+'.json'));
const child=read('child.json'),doc=JSON.parse(child),bundle=sha(child);
const kernel=sha(Buffer.from(doc.wasmBase64,'base64'));
const inspection=json('inspection'),review=json('review'),rollout=json('rollout');
const [seed,first,last]=review.results;
assert.equal(sha(read('seed.json')),bootstrap);
assert.equal(seed.bundle,bootstrap);
assert.deepEqual(review.results.map(x=>x.functions),[809,810,814]);
assert.deepEqual([...first.added,...last.added],edits.map(e=>'compiler.measure.'+e.value.split(' ')[0]));
for(const item of [inspection.bundleSha256,last.bundle])assert.equal(item,bundle);
for(const item of [inspection.kernelSha256,last.kernel,doc.manifest.sha256])assert.equal(item,kernel);
assert.equal(inspection.structuralChecksPassed,true);
assert.equal(inspection.built.byteIdentical,true);
assert.deepEqual([inspection.assets,inspection.built.functions,inspection.built.projections],[42,814,720]);
const base=readFileSync('build/columns-child.json');
assert.equal(sha(base),'cff6d5c67883e99183916da4a351a84d267eacc92ead92a045f0e39aff18b361');
// Only the three UI provenance comments may differ in the browser driver.
const previous=JSON.parse(base),browserAsset=previous.assets['/manager-app.js'];
const oldUI=JSON.parse(readFileSync('build/columns-inspection.json')).ui;
const prefix='/* Source Model Kappa: ';
assert.equal(browserAsset.bodyText.split(prefix+oldUI).length,4);
const normalized=browserAsset.bodyText.replaceAll(prefix+oldUI,prefix+inspection.ui);
assert.ok(normalized===doc.assets['/manager-app.js'].bodyText);
const before=boundary(previous),after=boundary(doc);
assert.deepEqual(after,{...before,modules:[after.modules[0],before.modules[1]],generated:inspection.built.functions});
assert.equal(after.modules[0].path,"/manager-app.js");
assert.equal(after.inherited.length,0);
const drivers=after.modules.map(m=>({path:m.path,libraryOrMixed:m.rows.reduce((n,r)=>n+r.library+r.mixed,0)}));
const observation=JSON.parse(readFileSync('../current/build/publisher-check.json'));
assert.equal(inspection.parent,observation.workspace.revision);
assert.equal(observation.path,'/artifacts/runtime-capabilities.json');
assert.equal(sha(doc.assets[observation.path].bodyText),observation.assetSha256);
const refusal=observation.result.contradictions[0].code;
assert.equal(refusal,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN');
for(const flag of [observation.result.admissionPassed,inspection.releaseReady,review.releaseReady,
 inspection.unresolved.runtimeComplete,inspection.unresolved.graphicalAuthoringOnly])assert.equal(flag,false);
const browser=read('browser.log');
for(const verb of ['preview','restore'])assert.ok(browser.includes('1 '+verb+' '+first.bundle));
assert.ok(read('restart.log').includes('New process rejected the wrong key, reopened by reference and regenerated '+bundle));
const values={Build:188,Links:196,Volume:384,Larger:196,Slots:491};
assert.ok(read('show.log').includes(JSON.stringify(values)+' '+bundle));
for(const engine of ['native','portable']){
 assert.ok(read('loop.log').includes(engine+' '+bundle+' '+JSON.stringify(values)));
 assert.ok(read('abi.log').includes(engine+' 28 refusals and eight new services'));
}
assert.deepEqual(rollout.after,rollout.before);
assert.equal(rollout.before.version,observation.workspace.version);
for(const phase of ['before','during','after'])assert.deepEqual(rollout.portable[phase],rollout[phase]);
assert.deepEqual([rollout.during.bundle,rollout.during.kernel,rollout.during.assets,rollout.during.executed],[bundle,kernel,42,81]);
assert.deepEqual(rollout.during.measurements,values);
assert.deepEqual(rollout.during.refusals,["UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN","UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN",refusal,"NON_GRAPHICAL_AUTHORING_FORBIDDEN"]);
const result={scope:rollout.scope,bundle,kernel,graphicalPreviewAndRestore:first.bundle,
 recoveredFromFixture:bundle,values,restored:rollout.after.version,
 generated:after.generated,interfaceSha256:after.interfaceSha256,imports:after.abi.imports.length,
 driverSha256:after.driverSha256,drivers,priorSingleFileCheck:{sha256:observation.assetSha256,refusal},
 localRefusals:rollout.during.refusals,missingEvidence:inspection.missingEvidence,releaseReady:false};
writeFileSync('build/measure-summary.json',JSON.stringify(result,null,2)+'\n');
console.log(bundle,drivers,refusal);
