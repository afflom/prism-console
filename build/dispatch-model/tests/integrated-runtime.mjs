import {successor,option,callScopes,selectionScopes,shortScopes,edgeScopes,scoped,scopePath,scopePin,reportScope} from './scope-image.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot} from './runtime.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import {reviewCompileTargets} from '../verifier/compile-targets.mjs';
import {equivalent} from '../bootstrap/compact-edge.mjs';

const expanded=process.argv.includes('--expanded');
const raw=readFileSync(scoped?scopePath:expanded?'build/runtime-expanded.json':'build/runtime-integration.json','utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),scoped?scopePin:expanded?'89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236':'5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b');
const bundle=JSON.parse(raw);
const base=successor?null:JSON.parse(readFileSync('build/handoff-files-child.json'));
const edge='/artifacts/edge-translator-shim.js';
const program=bundle.assets[edge].bodyText;
if(successor){
 assert.equal(sha(program),option('edge-pin'),'Different reviewed edge dispatcher');
}else if(edgeScopes){
 const {compactEdgeScopes}=await import('../bootstrap/compact-edge-scopes.mjs');
 const parent=readFileSync('build/compact-browser.json');
 assert.equal(sha(parent),'5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d');
 const {assets}=JSON.parse(parent);
 const parts=JSON.parse(assets['/artifacts/prism-runtime-library.json'].bodyText).drivers.edgeHost;
 assert.ok(compactEdgeScopes(assets[edge].bodyText,parts).compact===program);
}else if(callScopes){
 const before=readFileSync('build/selection-measurement-combined-short.json');
 assert.equal(sha(before),'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600');
 const review=JSON.parse(readFileSync('../../docs/evidence/edge-calls.json'));
 const prior=JSON.parse(readFileSync('../../docs/evidence/combined-primitives.json'));
 let restored=program;
 const strip=(a,b)=>{
   assert.equal(restored.split(a).length,2);
   restored=restored.replace(a,()=>b);
 };
 for(const site of review.sites)strip(site.source,prior.sites.find(s=>s.name===site.name).source);
 strip(';const edgeCalls='+JSON.stringify(review.model),'');
 assert.ok(restored===JSON.parse(before).assets[edge].bodyText);
}else if(selectionScopes){
 const {installNestedLocals}=await import('../bootstrap/nested-locals.mjs');
 const prior=readFileSync('build/selection-measurement-combined.json');
 assert.equal(sha(prior),'7d06cfb9ab453c2a7ede7c7f9942fa848630c102a0e210ed6fa255d1034a85a8');
 const parent=JSON.parse(prior);
 const library=JSON.parse(parent.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const {browser,translator}=installNestedLocals(parent,library);
 assert.ok(translator.out===program);
 assert.ok(browser.out===bundle.assets['/manager-app.js'].bodyText);
}else if(scoped){
 const parent=readFileSync(shortScopes?'build/service-edge.json':'build/account-inventory.json');
 assert.equal(sha(parent),shortScopes?'b932883647126da9719db4bb51fdf5b83e877b3dbd0143ecc4b2cae3fb1d6569':'d30317a85d948d66c4236cf7ac18d7185bdfbc77a42a2ec21de60bf19084c245');
 assert.ok(JSON.parse(parent).assets[edge].bodyText===program);
}else if(expanded){
 const {apply,routeEdits}=await import('../bootstrap/cross-os-identity.mjs');
 equivalent(apply(base.assets[edge].bodyText,routeEdits),program);
}else equivalent(base.assets[edge].bodyText,program);
assert.throws(()=>equivalent(program,program+'\nthrow Error();'),/changed/);
const host=await loadHost(program);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const models=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).builtInPrisms;
const results=[];
for(const portable of [false,true]){
 const run=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const targets={};
 for(const prismModel of models){
   const result=await run({action:'compile_wasm',prismModel});
   assert.ok(!result.isError);
   const guest=Buffer.from(result.structuredContent.wasmBase64,'base64');
   assert.ok(WebAssembly.validate(guest));
   assert.equal(sha(guest),result.structuredContent.sha256);
   targets[prismModel.prism]=sha(guest);
 }
 assert.equal(Object.keys(targets).length,models.length);
 const reply=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:bundle.manifest.sourceBlake3}});
 assert.ok(!reply.isError,reply.structuredContent?.code);
 assert.ok(JSON.stringify(reply.structuredContent.bundle)===raw,'Installed compiler failed to reproduce its image');
 let evidence;
 if(successor&&option('reports')){
   const names=['bindings','fields','isolation'];
   evidence={pins:Object.fromEntries(names.map(k=>[k,option(k+'-pin')])),
     reports:Object.fromEntries(names.map(k=>[k,readFileSync(option('reports')+'/'+reportScope+'-'+k+'.json')]))};
 }
 const report=reviewCompileTargets(raw,reply.structuredContent,evidence);
 assert.equal(report.outputs,42);
 results.push({outputs:report.outputs,subject:report.reviewSubjectBlake3,targets});
 console.log(portable?'portable':'native',report.outputs,models.length);
}
assert.deepEqual(results[0],results[1]);
writeFileSync(edgeScopes?'build/edge-scopes-generation.json':scoped?'build/'+reportScope+'-generation.json':expanded?'build/expanded-generation.json':'build/runtime-generation.json',JSON.stringify({sha256:sha(raw),capacity:measureEvidenceCapacity(bundle),
 engines:['native','portable'],...results[0]},null,2)+'\n');
