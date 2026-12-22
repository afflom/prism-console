// Only the candidate is supplied to the runtime. The harness sends public MCP
// operations to the bundled request handler without a filesystem or network port.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const raw=readFileSync('build/bundle.json'),seed=JSON.parse(raw);
const library='/artifacts/prism-runtime-library.json';
const doc=(b,path)=>JSON.parse(b.assets[path].bodyText);
const k=doc(seed,library).kernel,services=k.functions.filter(f=>f.service?.startsWith('compiler.'));
const report={scope:'Isolated MCP request handler with a fixture publisher directory. No publisher requests.',bundle:sha(raw),kernel:seed.manifest.sha256,
 inherited:k.functions.filter(f=>!f.derive).length,compilerServices:services.length,
 singleLayout:services.filter(f=>f.layouts?.length===1).length,multipleLayouts:services.filter(f=>f.layouts?.length>1).length,
 unrestrictedByLayout:services.filter(f=>!f.layouts).map(f=>f.service)};
let n=0;
async function fresh(b){
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\n// boot '+(++n));
 const d=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'test');
 const call=await boot(host,d.wasmBytes,d.assets);
 const list=await call({},'','tools/list');
 assert.ok(list.tools.find(t=>t.name==='prism_compile').inputSchema.properties.action.enum.includes('rebuild_workspace'));
 return async(view,edits,fail)=>{
   const ctx=edits?{view,expectedSource:b.manifest.sourceBlake3,edits}:{view};
   const r=await call({action:'rebuild_workspace',context:ctx});
   if(fail){assert.equal(r.isError,true);assert.equal(r.structuredContent.code,fail);return fail}
   assert.ok(!r.isError,r.structuredContent.code);
   return r.structuredContent;
 };
}
const call=await fresh(seed);
const model=await call('model');
const rule=model.runtime.services['compiler.planeInstruction'].output;
const predicate=rule.$branch[0];
const denied={op:'setProjection',service:'compiler.planeInstruction',value:{$branch:[{$not:{$not:predicate}},...rule.$branch.slice(1)]}};
report.unlistedEdit=await call('bundle',[denied],'UNREVIEWED_COMPILER_LAYOUT');
const edit={op:'setProjection',service:'compiler.serviceLine',path:[1],value:'\r\n'};
const child=await call('bundle',[edit]);
assert.equal(child.releaseReady,false);
assert.notEqual(child.bundle.manifest.sha256,seed.manifest.sha256);
assert.equal(doc(child.bundle,sourcePath).runtime.services[edit.service].output[1],edit.value);
report.edited=sha(JSON.stringify(child.bundle));
report.editedKernel=child.bundle.manifest.sha256;
const restart=await fresh(child.bundle);
const next=await restart('bundle');
assert.equal(sha(JSON.stringify(next.bundle)),report.edited);
assert.equal(next.releaseReady,false);
report.coldRebuild=report.edited;
const original=await restart('bundle',[{...edit,value:'\n'}]);
assert.equal(sha(JSON.stringify(original.bundle)),report.bundle);
report.reverted=report.bundle;
console.log(JSON.stringify(report,null,2));
