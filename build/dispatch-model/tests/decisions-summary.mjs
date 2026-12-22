// Keep offline evidence scoped to one bundle even when the kernel is reused.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {bootstrap,edits} from './decisions-inputs.mjs';
const sha=data=>createHash('sha256').update(data).digest('hex');
const text=name=>readFileSync('build/decisions-'+name,'utf8');
const read=name=>JSON.parse(text(name+'.json'));
const log=name=>text(name+'.log');
const seed=read('seed'),doc=read('child'),bundle=sha(text('child.json'));
const review=read('review'),report=read('inspection'),handoff=read('handoff'),slot=read('rollout');
const parent=readFileSync('build/measure-child.json');
assert.equal(sha(parent),'9b65a21bc41550750aa1efaad8217dad0c3c88df8c1eead56535c017d0a67bb0');
const live=JSON.parse(readFileSync('../current/build/publisher-check.json'));
assert.equal(sha(text('seed.json')),bootstrap);
const [initial,first,last]=review.results;
assert.deepEqual([initial.bundle,last.bundle,handoff.bundleSha256,report.bundleSha256],[bootstrap,bundle,bundle,bundle]);
assert.equal(new Set(review.results.map(r=>r.bundle)).size,3);
assert.equal(handoff.subject,report.reviewSubjectBlake3);
assert.deepEqual(last.requests,edits);
const kernel=sha(Buffer.from(doc.wasmBase64,'base64'));
assert.ok(seed.wasmBase64===doc.wasmBase64);
assert.ok(review.results.every(r=>r.kernel===kernel));
assert.equal(kernel,report.kernelSha256);
const old=boundary(JSON.parse(parent)),current=boundary(doc),installed=boundary(seed);
assert.equal(old.interfaceSha256,current.interfaceSha256);
assert.deepEqual(old.abi,current.abi);
assert.deepEqual(current.abi,installed.abi);
assert.deepEqual(current.inherited,[]);
assert.equal(current.generated,816);
assert.equal(current.libraryOrMixed,old.libraryOrMixed-1);
const library=x=>JSON.parse(x.assets['/artifacts/prism-runtime-library.json'].bodyText);
const {drawer:initialPolicy,...original}=library(seed).drivers;
const {drawer:policy,...rest}=library(doc).drivers;
assert.deepEqual(rest,original);
assert.notDeepEqual(policy,initialPolicy);
assert.deepEqual(library(seed).kernel,library(doc).kernel);
for(const op of ['preview','restore'])assert.ok(log('browser').includes('1 '+op+' '+first.bundle));
assert.ok(log('show').includes('Rendered '+bundle));
assert.ok(log('restart').includes('New process rejected the wrong key, reopened by reference and regenerated '+bundle));
assert.ok(log('abi').includes('132 edge decisions'));
for(const engine of ['native','portable'])assert.ok(log('abi').includes(engine+' 27 refusals'));
for(const phase of ['before','during','after'])assert.deepEqual(slot[phase],slot.portable[phase]);
assert.deepEqual(slot.before,slot.after);
assert.deepEqual([slot.during.bundle,slot.during.kernel,slot.during.executed],[bundle,kernel,81]);
assert.equal(slot.after.version,live.workspace.version);
assert.equal(sha(doc.assets[live.path].bodyText),live.assetSha256);
assert.equal(live.result.admissionPassed,false);
assert.equal(report.parent,live.workspace.revision);
assert.equal(live.result.contradictions[0].code,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN');
assert.ok(slot.during.refusals.includes(live.result.contradictions[0].code));
for(const result of [report,review,handoff])assert.equal(result.releaseReady,false);
const summary={scope:slot.scope,bundle,kernel,subject:handoff.subject,generated:current.generated,
 previousLibraryOrMixed:old.libraryOrMixed,remainingLibraryOrMixed:current.libraryOrMixed,
 interfaceSha256:current.interfaceSha256,hostImports:current.abi.imports.length,
 guiPreviewAndRestore:first.bundle,recovered:bundle,changes:review.changed,
 handoffParts:handoff.parts,rollback:slot.after.version,refusals:slot.during.refusals,
 previousPublisherRefusal:{path:live.path,sha256:live.assetSha256,code:live.result.contradictions[0].code},
 missingEvidence:report.missingEvidence,releaseReady:false};
writeFileSync('build/decisions-summary.json',JSON.stringify(summary,null,2)+'\n');
console.log(bundle,current.libraryOrMixed,slot.after.version);
