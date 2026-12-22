import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {capacity} from './plan-capacity.mjs';
const records=process.argv.includes('--records'),relations=records?'records':process.argv.includes('--relations'),profile=records?'records':relations?'relation':'manifest';
const {edits,bootstrap,formDefinition,formApplication}=await import('./'+profile+'-inputs.mjs');
import {boundary} from '../verifier/runtime-boundary.mjs';
const read=name=>readFileSync('build/'+profile+'-'+name);
const doc=name=>JSON.parse(read(name+'.json'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const {observations}=doc('review'),[seed,first,last]=observations;
const inspection=doc('inspection'),browser=doc('browser');
for(const stage of ['seed','child']){
 const mcp=JSON.parse(doc(stage).assets['/mcp-manifest.json'].bodyText);
 const schema=name=>mcp.tools.find(t=>t.name===name).inputSchema;
 const rule=schema('prism_compile').then.properties.context.properties.edits.items;
 assert.deepEqual(schema('prism_workspace_draft').properties.edits.items,rule);
 const valid=new Ajv({strict:false}).compile(rule);
 for(const e of [...edits,formDefinition,formApplication])assert.equal(valid(e),true,JSON.stringify(valid.errors));
 if(records)for(const value of [['upload/path','manifest/path'],['upload/path','plan.baseSource'],['upload/path','upload/path'],['upload/draftKey']])
   assert.equal(valid({...edits[0],value}),false);
 if(relations)for(const value of [['plan.baseSource'],['plan.baseSource','receipt.sourceBlake3'],['plan.libraryBlake3','receipt.libraryBlake3','binding.libraryBlake3']])
   assert.equal(valid({...edits[0],value}),false);
 for(const e of [{...edits[0],approved:true},{...edits[0],control:'prototype'},{...edits[0],value:['manifest/unknown']},
  {...edits[1],value:['manifest/size','manifest/size']},{...formDefinition,authority:'issuer'}])assert.equal(valid(e),false);
}
const native=doc('native'),portable=doc('portable');
assert.equal(sha(read('seed.json')),bootstrap);
assert.equal(seed.bundle,bootstrap);
assert.equal(sha(read('child.json')),last.bundle);
assert.equal(read('child.json').length,last.bytes);
assert.ok(last.bytes<8388608);
assert.deepEqual([inspection.source,inspection.kernelSha256,inspection.reviewSubjectBlake3,inspection.bundleSha256],
 [last.source,last.kernel,last.subject,last.bundle]);
assert.equal(inspection.built.byteIdentical,true);
assert.equal(inspection.releaseReady,false);
for(const log of ['loop','portable-loop']){
 const rows=read(log+'.log').toString().trim().split('\n');
 const wanted=observations.map(({label,bundle,kernel,source})=>[label,bundle,kernel,source].join(' '));
 wanted.push('Restored '+last.bundle);
 if(log==='loop')wanted.push('Direct '+last.bundle);
 assert.deepEqual(rows,wanted);
}
for(const [actual,expected,ops] of [[browser.preview,first,edits.slice(0,1)],[browser.applied,last,edits]]){
 assert.deepEqual(actual.operations,ops);
 assert.equal(actual.source,expected.source);
 assert.equal(actual.kernel,expected.kernel);
}
assert.equal(browser.applied.bundle,inspection.bundleBlake3);
assert.ok(read('restart.log').toString().includes('New process rejected the wrong key, reopened by reference and regenerated '+last.bundle));
assert.deepEqual({...native,engine:'portable'},portable);
assert.equal(native.bundle,last.bundle);
assert.equal(native.subject,last.subject);
assert.equal(native.graph.reviewSubjectBlake3,last.subject);
assert.equal(native.graph.plantedDefectsCaught,52);
assert.equal(native.graph.replay.matched,true);
assert.equal(native.graph.releaseReady,false);
assert.equal(native.graph.standards.allPassed,false);
const refusals=native.graph.standards.contradictions;
assert.deepEqual(refusals.map(x=>x.code),['UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN','UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',
 'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
assert.match(refusals[0].message,/standards-conformance-witness.*type=/);
assert.match(refusals[1].message,/catalogKappa/);
const prior=JSON.parse(readFileSync('../current/build/publisher-check.json'));
assert.equal(prior.workspace.revision,inspection.parent);
assert.equal(sha(doc('child').assets[prior.path].bodyText),prior.assetSha256);
assert.equal(prior.result.admissionPassed,false);
assert.deepEqual([native.testedRules,native.refused.length,native.alterations],[8,22,72]);
const before=boundary(JSON.parse(readFileSync(records?'build/context-parts-seed.json':relations?'build/manifest-child.json':'build/sparse-seed.json'))),after=boundary(doc('child'));
assert.deepEqual(after.abi,before.abi);
assert.deepEqual(after,doc('boundary'));
assert.deepEqual(after.inherited,[]);
const counts=host=>host.modules.map(m=>({path:m.path,libraryOrMixed:m.rows.reduce((n,r)=>n+r.library+r.mixed,0)}));
if(records){
 // Generic comparison and projection callbacks in the handoff adapter.
 // Preserve explicit accounting until the host boundary is reviewed.
 for(const [m,mod] of after.modules.entries())for(const [r,row] of mod.rows.entries()){
   const prior=before.modules[m].rows[r];
   assert.equal(row.entry,prior.entry);
   assert.equal(row.mixed,prior.mixed);
   assert.equal(row.library-prior.library,row.entry==='requireMatch'?4:0);
 }
}else assert.equal(before.libraryOrMixed-after.libraryOrMixed,relations?0:1);
if(relations)assert.equal(native.relationChanges,46);
if(records){
 assert.equal(native.recordChanges,20);
 const register=doc('register');
 assert.equal(register.bundleSha256,last.bundle);
 assert.equal(register.definitions.length,161);
 assert.equal(register.outputs.length,11);
}
const report={scope:'Isolated Chromium, disposable ledger and two restricted MCP clients. No publisher writes.',
 ...(records?{recordChanges:native.recordChanges}:{}),...(relations?{relationChanges:native.relationChanges,capacity:capacity(read('child.json'))}:{}),installation:bootstrap,first:first.bundle,...last,edits,generated:after.generated,assets:inspection.assets,
 remainingBytes:8388607-last.bytes,privateParts:native.parts,manifestChangesRefused:native.testedRules,
 planChangesRefused:native.refused.length,fieldChangesRefused:native.alterations,defectsCaught:native.graph.plantedDefectsCaught,
 priorHost:counts(before),currentHost:counts(after),
 refusals,missingEvidence:inspection.missingEvidence,releaseReady:false};
writeFileSync('build/'+profile+'-summary.json',JSON.stringify(report,null,2)+'\n');
console.log('Reviewed',last.bundle,'Release held.');
