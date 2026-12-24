// Produce an unsigned input for a new observation run. Never publish or attest it.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {projectKernel,projectManager} from './declaration-projection.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const capsPath='/artifacts/runtime-capabilities.json';
const edge='/artifacts/edge-translator-shim.js';
const table='/artifacts/uorc-rule-table-v1.json';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const digest=bytes=>'blake3:'+Buffer.from(blake3(Buffer.from(bytes))).toString('hex');

export async function prepareDeclaration(bundle,caps){
 const review=runtimeReview(bundle);
 const {counts}=review.decisions;
 assert.equal(review.boundary.inherited.length,0,'Inherited kernel functions');
 assert.equal(counts.modelTargetCallbacks,0,'Unreviewed application callbacks');
 assert.equal(counts.genericCallbacks,review.callbacks.totals.libraryAndMixed);
 assert.equal(caps.inPrismRuntimeComplete,true);
 assert.equal(caps.graphicalAuthoringOnly,true);
 assert.equal(caps.hostToolchainRequired,false);
 const bytes=await reproduce(bundle,caps,review.boundary.generated);
 const file='build/unsigned-'+sha(bytes)+'.json';
 writeFileSync(file,bytes,{flag:'wx'});
 console.log('Unsigned candidate requires new observations and publisher evaluation',file);
}

// The control runs the same compilation and byte checks without changing either flag.
export async function checkUnchanged(bundle){
 const expected=JSON.parse(bundle.assets[capsPath].bodyText);
 assert.equal(expected.inPrismRuntimeComplete,false);
 assert.equal(expected.graphicalAuthoringOnly,false);
 const bytes=await reproduce(bundle,expected,runtimeReview(bundle).boundary.generated);
 assert.ok(bytes.equals(Buffer.from(JSON.stringify(bundle))),'Control did not reproduce its input');
}

// Exercise both compilers without writing an unsupported declaration.
export async function checkUnsupported(bundle){
 const review=runtimeReview(bundle);
 assert.ok(review.decisions.counts.modelTargetCallbacks>0);
 const {modelKappa,...fields}=JSON.parse(bundle.assets[capsPath].bodyText);
 fields.inPrismRuntimeComplete=fields.graphicalAuthoringOnly=true;
 const caps={...fields,modelKappa:digest(canonical(fields))};
 const result=await reproduce(bundle,caps,review.boundary.generated);
 const child=JSON.parse(result);
 assert.throws(()=>runtimeReview(child),/Missing live graph review/);
 const check=implementationCheck(bundle,caps,JSON.parse(child.assets[sourcePath].bodyText));
 for(const [path,error] of [['/manager-app.js',/Unexpected controller/],[edge,/Changed implementation/]]){
  const asset={...child.assets[path],bodyText:child.assets[path].bodyText+' '};
  assert.throws(()=>check({...child,assets:{...child.assets,[path]:asset}}),error);
 }
 assert.throws(()=>check({...child,wasmBase64:bundle.wasmBase64}),/Unexpected kernel/);
 assert.throws(()=>check({...child,manifest:bundle.manifest}),{name:'AssertionError',expected:child.manifest.ruleTableKappa});
}

function implementationCheck(bundle,caps,source){
 const expectedKernel=projectKernel(bundle,caps).toString('base64');
 const expectedManager=projectManager(bundle,source);
 const {kappa,...rules}=JSON.parse(bundle.assets[table].bodyText);
 assert.equal(kappa,digest(canonical(rules)));
 rules.inPrismRuntimeComplete=caps.inPrismRuntimeComplete;
 const expectedTable={...rules,kappa:digest(canonical(rules))};
 return child=>{
  assert.deepEqual(JSON.parse(child.assets[table].bodyText),expectedTable);
  assert.equal(child.manifest.ruleTableKappa,expectedTable.kappa);
  assert.ok(child.assets['/manager-app.js'].bodyText===expectedManager,'Unexpected controller change');
  for(const path of [edge,'/artifacts/prism-runtime-library.json'])
   assert.ok(bundle.assets[path].bodyText===child.assets[path].bodyText,'Changed implementation '+path);
  assert.ok(child.wasmBase64===expectedKernel,'Unexpected kernel change');
 };
}

async function reproduce(bundle,caps,generated){
 const promote=caps.inPrismRuntimeComplete;
 const source=JSON.parse(bundle.assets[sourcePath].bodyText);
 const old=source.models[capsPath],{modelKappa,...fields}=old;
 assert.equal(fields.inPrismRuntimeComplete,false);
 assert.equal(fields.graphicalAuthoringOnly,false);
 // The compiler derives the emitted digest from the fields, as in compileCoverage.
 assert.deepEqual(JSON.parse(bundle.assets[capsPath].bodyText),{...fields,modelKappa:digest(canonical(fields))});
 fields.inPrismRuntimeComplete=fields.graphicalAuthoringOnly=promote;
 assert.deepEqual(caps,{...fields,modelKappa:digest(canonical(fields))});
 if(promote)source.models[capsPath]=caps;
 const check=implementationCheck(bundle,caps,source);
 const body=Buffer.from(JSON.stringify(source));
 const host=await loadHost(bundle.assets[edge].bodyText);
 const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const assets=new Map(base.assets);
 assets.set(sourcePath,{...assets.get(sourcePath),body});
 let bytes;
 for(const portable of [false,true]){
  const run=await boot(host,base.wasmBytes,assets,portable);
  const r=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:digest(body)}});
  assert.ok(!r.isError,r.structuredContent?.code);
  const {bundle:child,releaseReady,runtimeCoverage}=r.structuredContent;
  assert.equal(releaseReady,false);
  assert.deepEqual(runtimeCoverage,{modeledFunctions:generated,importedOrMixed:0,
   inheritedHandlers:0,inPrismRuntimeComplete:promote,graphicalAuthoringOnly:promote});
  assert.deepEqual(JSON.parse(child.assets[sourcePath].bodyText),source);
  assert.deepEqual(JSON.parse(child.assets[capsPath].bodyText),caps);
  check(child);
  const raw=Buffer.from(JSON.stringify(child));
  assert.ok(raw.length<8388608);
  if(portable)assert.ok(bytes.equals(raw),'Declaration rebuild drift');
  else bytes=raw;
 }
 return bytes;
}
