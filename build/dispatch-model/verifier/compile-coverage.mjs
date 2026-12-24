// Check the compiler's claims separately from the counts it reports. Positive
// declarations require an independently classified inventory and prior pinned
// browser and isolation runs. Generation cannot depend on its own final index.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {runtimeReview} from './runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const capsPath='/artifacts/runtime-capabilities.json',tablePath='/artifacts/uorc-rule-table-v1.json';

export function checkObservations(raw,source,evidence){
 const image=sha(raw);
 const read=name=>{
   const data=evidence?.reports?.[name],pin=evidence?.pins?.[name];
   assert.ok(Buffer.isBuffer(data)&&sha(data)===pin,'Missing or unreviewed '+name);
   return JSON.parse(data);
 };
 const bindings=read('bindings'),fields=read('fields'),isolation=read('isolation');
 const forms=Object.keys(source.graph.authoring.forms);
 const edits=Object.keys(source.graph.authoring.fields).filter(k=>source.graph.authoring.fields[k].edit);
 assert.ok(forms.length&&edits.length,'Missing authoring controls');
 for(const [row,controls] of [[bindings,forms],[fields,edits]]){
   assert.equal(row.bundleSha256,image);
   assert.match(row.requestsSha256,/^[a-f0-9]{64}$/);
   assert.deepEqual(row.controls,controls);
 }
 assert.deepEqual(fields.edits.map(e=>[e.op,e.control]),edits.map(key=>['submitForm',key]));
 assert.deepEqual(isolation.map(r=>r.engine),['native','portable']);
 for(const row of isolation){
   assert.equal(row.sha256,image);
   assert.equal(row.bytes,Buffer.byteLength(raw));
   assert.deepEqual(row.denied,['fs.read','fs.write','child','worker','addons','wasi']);
   assert.equal(row.sourceReadsRefused,3);
   assert.equal(row.subprocessRefused,true);
 }
}

export function compileCoverage(raw,source,library,caps,table,reported,evidence){
 const {modelKappa:prior,...fields}=source.models[capsPath];
 const {inPrismRuntimeComplete,graphicalAuthoringOnly}=fields;
 assert.equal(typeof inPrismRuntimeComplete,'boolean');
 assert.equal(typeof graphicalAuthoringOnly,'boolean');
 assert.ok(!Object.hasOwn(source.models[tablePath],'inPrismRuntimeComplete'),'Duplicate runtime claim');
 assert.equal(table.inPrismRuntimeComplete,inPrismRuntimeComplete,'Stale rule table');
 const modelKappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical(fields)))).toString('hex');
 assert.deepEqual(caps,{...fields,modelKappa},'Stale runtime capabilities');
 const functions=library.kernel.functions;
 const modeledFunctions=functions.filter(row=>typeof row.derive==='string'&&row.derive.length&&
   row.body==null&&row.fragments==null).length;
 const coverage={modeledFunctions,importedOrMixed:functions.length-modeledFunctions,
   inheritedHandlers:Object.keys(library.handlers??{}).length,inPrismRuntimeComplete,graphicalAuthoringOnly};
 assert.deepEqual(reported,coverage,'Inconsistent runtime coverage');
 assert.ok(modeledFunctions>0&&modeledFunctions===functions.length,'Inherited or mixed function');
 if(inPrismRuntimeComplete||graphicalAuthoringOnly){
   assert.equal(coverage.inheritedHandlers,0);
   const review=runtimeReview(JSON.parse(raw));
   assert.equal(review.boundary.generated,modeledFunctions);
   assert.equal(review.boundary.inherited.length,0);
   assert.equal(review.decisions.counts.modelTargetCallbacks,0,'Unreviewed application callbacks');
   assert.equal(review.decisions.counts.genericCallbacks,review.callbacks.totals.libraryAndMixed);
   checkObservations(raw,source,evidence);
 }
 return coverage;
}
