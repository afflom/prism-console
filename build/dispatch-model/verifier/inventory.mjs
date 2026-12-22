// Recompute the index and rebuild the reduced inventory from the sealed parent.
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {rebuild} from './kernel.mjs';
const built=new Set();
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const checksum=x=>'blake3:'+Buffer.from(blake3(Buffer.from(canonical(x)))).toString('hex');
export function reviewInventory(report,bundle,inspection,policy){
 const read=p=>JSON.parse(bundle.assets[p].bodyText);
 const model=read('/artifacts/prism-workspace-source.json');
 const {prismSummaries:rows}=model.models['/mcp-snapshot.json'];
 const first=structuredClone(rows[0]);
 assert.equal(first.prism,'access-control');
 assert.equal(first.facetBitmask,4095);
 assert.equal(first.complete,true);
 assert.equal(first.inSpec,true);
 Object.assign(rows[0],{complete:false,inSpec:false,facetBitmask:0});
 const source='blake3:'+Buffer.from(blake3(Buffer.from(JSON.stringify(model)))).toString('hex');
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.equal(report.childSource,source);
 assert.notEqual(report.childKernel,inspection.kernelSha256);
 assert.match(report.childKernel,/^[a-f0-9]{64}$/);
 const {kappa,...context}=read('/artifacts/agent-operating-context.json');
 assert.equal(kappa,checksum(context));
 const digests=entry=>Array(3).fill(checksum({...context,allPrismsInSpec:entry.inSpec}));
 const trace=entry=>['native','portable'].map(engine=>({engine,changed:1,contextDigests:digests(entry),prismCount:rows.length,allPrismsInSpec:entry.inSpec,entries:rows.length,first:entry}));
 assert.deepEqual(report.runs,[...trace(first),...trace(rows[0])]);
 assert.deepEqual(report.rejected,[...Array(3).fill('INVALID_PRISM_INVENTORY'),...Array(4).fill('PRISM_INVENTORY_MISMATCH'),
   ...Array(4).fill('INCONSISTENT_PRISM_SUMMARY'),'STALE_PRISM_SUMMARY','STALE_PRISM_SUMMARY','UNKNOWN_PRISM_STANDARD','INVALID_PRISM_FACETS']);
 const key=[inspection.bundleSha256,source,report.childKernel].join('/');
 if(!built.has(key)){
   model.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(model.runtime.services);
   rebuild(read('/artifacts/prism-runtime-library.json').kernel,model.models['/artifacts/console-ui-model.json'].builtInPrisms,
     model.graph.transport.partBytes,report.childKernel,read('/artifacts/runtime-capabilities.json'),read('/simd-lowering-manifest.json'),
     model.graph.identityKeys,policy.kernel,model);
   built.add(key);
 }
 return {declared:rows.length,childKernel:report.childKernel,refusals:report.rejected.length};
}
