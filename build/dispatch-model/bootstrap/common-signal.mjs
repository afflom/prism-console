// Project the reviewed transcript and actual revision event into the staged
// release signal. No changes to the admission rules or graph-only path.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const {extractProtocolChecks,deriveAdvertisedCapabilities}=await import(resolve(process.argv[2]??'.','verifier/capability-transcript.mjs'));
const sha=b=>createHash('sha256').update(b).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
const raw=readFileSync('build/common-replay.json');
assert.equal(sha(raw),'d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01');
const image=JSON.parse(raw),library='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(image.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(image.assets[p].bodyText));
const contract=source.graph.authoring.verification;
const observer='/artifacts/admission-observer-model.json';
const digest=value=>'blake3:'+host.blake3Hex(Buffer.from(canonical(value)));
contract.observations={
 transcript:'/artifacts/capability-conformance-transcript.json',
 witness:'/artifacts/standards-conformance-witness.json',observer,
 observerKappa:JSON.parse(image.assets[observer].bodyText).modelKappa,
 advertised:digest(deriveAdvertisedCapabilities(image).groups),
 definitions:extractProtocolChecks(image).definitionsDigest,minimumNegatives:8,
 source:'uor://uor/prisms/otel',
 eventFields:['specVersion','allPassed','plantedDefectsCaught','plantedDefectsTotal','ruleTableRankCount','closureGates','batteryRevision'],
 message:'The reviewed capability or observer evidence is incomplete.'
};
for(const field of ['capabilityBijectionVerified','antiMockVerified','observerPatternActive'])
 contract.verified[field]=field;
const pieces=lib.drivers.controller;
function replace(before,after){
 const parts=pieces[14].split(before);
 assert.equal(parts.length,2,before);
 pieces[14]=parts.join(after);
}
const declaration='async function checkedGraphOperations(';
replace(declaration,readFileSync('src/successor-observations.js','utf8')+declaration);
replace('project(standards,c.verified)','project({...standards,...successorObservations(bundle,reply,c.observations)},c.verified)');
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const call=await boot(host,wasmBytes,assets);
const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
assert.equal(result.structuredContent.releaseReady,false);
const child=result.structuredContent.bundle,bytes=pack(child);
const app=child.assets['/manager-app.js'].bodyText;
parse(app,{ecmaVersion:'latest',sourceType:'module'});
assert.ok(app.includes('function successorObservations(')&&app.includes(JSON.stringify(contract.verified)));
assert.ok(bytes.length<8388608);
assert.equal(sha(bytes),'ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501');
console.log(sha(bytes),bytes.length,child.manifest.sha256,child.manifest.sourceBlake3);
writeFileSync('build/common-signal.json',bytes);
