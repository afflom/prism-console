// Expose the installed evaluator and pending-edit checker for a differential
// test in memory. Only the export list changes. Never publish this module.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,sourcePath} from './runtime.mjs';
const raw=readFileSync(0),b=JSON.parse(raw);
const review=JSON.parse(readFileSync('build/compose-coverage.json'));
assert.equal(createHash('sha256').update(raw).digest('hex'),review.bundle);
const source=JSON.parse(b.assets[sourcePath].bodyText);
const kernel=JSON.parse(b.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const env=host.createHostEnv(),op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const wat=op('print',Buffer.from(b.wasmBase64,'base64')).toString();
const expose=['compiler.receiptValues','compiler.previewReceipt','agent.workspace'].map(service=>{
 const slot=kernel.functions.findIndex(f=>f.service===service);
 assert.ok(slot>=0);
 return '(export "'+service+'" (func '+(slot+kernel.imports.length)+'))';
});
const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+expose.join('')+')');
const instance=await host.instantiateKernel(await host.compileKernel(bytes),env.imports);
env.attach(instance);
const run=(key,...args)=>env.get(instance.exports[key](...args.map(env.alloc)));
const catalog=source.runtime.services['compiler.receiptValues'].output;
let checked=0,allowed=0;
for(const path of ['/','/manager-app.js','text/plain','text/plain.js','/é/β'])for(const chunkCount of [1,2,3])for(const chunkIndex of [0,1]){
 if(chunkIndex>=chunkCount)continue;
 const contentType='text/plain';
 const entry={path,contentType,chunkCount,chunkIndex};
 const valid=path.length>1&&!path.startsWith(contentType);
 const results=run('compiler.receiptValues',entry);
 assert.equal(results.Allowed.value,valid);
 assert.equal(results.KnownPosition.value,true);
 assert.equal(results.Media.value,path===contentType);
 assert.equal(results.AtStart.value,chunkIndex===0);
 assert.equal(results.Later.value,chunkIndex>0);
 assert.equal(run('compiler.previewReceipt',catalog,source.graph.authoring.composition.fields,entry),valid);
 const args={...entry,action:'resume_artifact',visibility:'private',draftId:'release-'+'d'.repeat(64),contentBase64:'YQ==',recordUuid:'a'.repeat(64)};
 const plan=run('agent.workspace',{name:'prism_workspace_draft',arguments:args},{state:{phase:'start'}});
 if(valid){assert.equal(plan.invoke?.arguments?.recordUuid,args.recordUuid);allowed++}
 else assert.deepEqual(plan,{error:'PRIVATE_RECEIPT_RULE_FAILED'});
 checked++;
}
const result={bundle:review.bundle,checked,allowed,denied:checked-allowed};
writeFileSync('build/compose-execution.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
