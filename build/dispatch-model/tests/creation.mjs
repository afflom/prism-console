// Only creation can fill the twelve facets. A pinned reference is not a
// conformance result. Check both tool paths from the public MCP entry point.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {boot,loadHost} from './runtime.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {wasmBytes,assets}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
const required=JSON.parse(bundle.assets['/mcp-manifest.json'].bodyText).graphqlSchema.mandatoryFacets;
assert.equal(required.length,12);
for(const portable of [false,true]){
 const call=await boot(host,wasmBytes,assets,portable);
 const graph=async args=>(await call(args,'prism_model_graph','tools/call')).structuredContent;
 const prism='sample',uri='uor://prism/prisms/sample',title='Sample Δ';
 const created=await graph({action:'create_prism_graph',prism,uri,title});
 assert.equal(created.templateGenerated,true);
 assert.equal(created.ok,true,JSON.stringify(created.contradictions));
 const {prismModel:model}=created;
 assert.deepEqual(Object.keys(model.facets).sort(),required.toSorted());
 assert.equal(model.facets.humanStakeholder.goal,'Serve humans cleanly via '+title);
 assert.equal(model.facets.api.uri,uri);
 const proof=model.facets.standardsProfile;
 assert.ok(proof.standards.length>0);
 assert.deepEqual(proof.referencedStandards,proof.standards);
 for(const k of ['implementationLevel','conformanceStatus'])assert.ok(!Object.hasOwn(proof,k));
 const graphEdit=await graph({action:'apply_graph_ops',prismModel:model,ops:[{op:'add_state',name:'Review'}]});
 assert.ok(graphEdit.prismModel.facets.uml.states.includes('Review'));
 assert.deepEqual(graphEdit.prismModel.facets.standardsProfile,proof);
 const check=options=>graph({action:'validate_completeness',...options});
 for(const args of [{uri},{prismModel:{prism,uri}},{prismModel:model,ops:[{op:'add_state',name:'Unauthorized'}]}]){
   const response=await check(args);
   assert.equal(response.templateGenerated,false);
   assert.equal(response.ok,false);
   assert.ok(response.contradictions.some(c=>c.code==='VALIDATION_INPUT_MISSING'));
 }
 const partial=structuredClone(model);delete partial.facets.api;
 const rejected=await check({prismModel:partial});
 assert.equal(rejected.complete,false);
 assert.equal(rejected.templateGenerated,false);
 assert.ok(!Object.hasOwn(rejected.prismModel.facets,'api'));
 assert.ok(rejected.missingFacets.includes('api'));
 assert.equal((await check({prismModel:model})).complete,true);
 console.log(portable?'Portable':'Native','creation generated 12 facets without an attestation and validation preserved incomplete input.');
}
