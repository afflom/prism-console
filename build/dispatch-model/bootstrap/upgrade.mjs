import {replacements,replacementType,verifyReplacements} from './replacements.mjs';
// Transition from an existing Prism model without a Rust, Cargo or WAT build.
// The input release is pinned locally for the development trial.
import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync as write,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const lib='/artifacts/prism-runtime-library.json',catalog='compiler.intrinsicCatalog';
const parent=read(process.argv.slice(2).find(x=>x!=='--resume')||'../lowering/build/revision.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(parent),'74ded1235e75c0e1cec4ef2fd9ee81cff46ae75bbd141688e0133587896f95b8');
const old=JSON.parse(parent),driver=old.assets['/artifacts/edge-translator-shim.js'].bodyText;
let host=await loadHost(driver),key=text=>host.blake3Hex(Buffer.from(text));
const model=JSON.parse(read('models/workspace.json')),ports=JSON.parse(read('bootstrap/ports.json'));
const oldDoc=path=>JSON.parse(old.assets[path].bodyText),bridge=oldDoc(sourcePath),bridgeABI=oldDoc(lib);
const spec=model.runtime.services[catalog];
const original=structuredClone(spec);

delete original.output.$data.operators.$expressionFrame;
delete original.output.$data.adapterResults.visitOperand;
assert.equal(original.actions.actions.result.resultChecks.services.pop(),'compiler.expression');
assert.deepEqual(original,bridge.runtime.services[catalog]);
assert.deepEqual(model.runtime.guestExports,bridge.runtime.guestExports);
assert.deepEqual(model.runtime.spanTable,bridge.runtime.spanTable);
const pack=(source,abi)=>{
 const library=Buffer.from(JSON.stringify(abi));
 source.library='blake3:'+key(library);
 return new Map([[sourcePath,{body:Buffer.from(JSON.stringify(source))}],[lib,{body:library}]]);
};
const build=async (bundle,inputs,stage)=>{
 const run=await boot(host,Buffer.from(bundle.wasmBase64,'base64'),inputs);
 const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!result.isError,stage+' '+result.structuredContent.code);
 const {bundle:next,...receipt}=result.structuredContent;
 const hash=sha(JSON.stringify(next));
 assert.equal(sha(Buffer.from(next.wasmBase64,'base64')),next.manifest.sha256);
 console.log(stage,hash);
 return {bundle:next,hash,receipt};
};
const abi=structuredClone(bridgeABI);
for(const entry of ['compiler:compiler.intrinsicCatalog','extension:compiler.installProjection']){
 const rule=ports[entry],prior=abi.kernel.functions.find(f=>f.service===rule.service);
 assert.deepEqual(rule.layouts,[key(canonical(model.runtime.services[rule.service]))]);
 assert.deepEqual(prior.dependencies,rule.dependencies);
 prior.layouts=rule.layouts;
}
const target=pack(model,abi);
for(const [path,name]of [[lib,'runtime'],[sourcePath,'source']])write('build/'+name+'.json',target.get(path).body);
const first=await build(old,target,'transition');
host=await loadHost(first.bundle.assets["/artifacts/edge-translator-shim.js"].bodyText);
const second=await build(first.bundle,target,'resident replay');
assert.equal(second.hash,first.hash);
assert.deepEqual(second.receipt,first.receipt);
const {bundle,receipt}=second;
write('build/bundle.json',JSON.stringify(bundle));
write('build/kernel.wasm',Buffer.from(bundle.wasmBase64,'base64'));
write('build/receipt.json',JSON.stringify(receipt,null,2));
write('build/upgrade.json',JSON.stringify({parent:sha(parent),interfaces:[catalog,"compiler.installProjection"],
 source:receipt.sourceBlake3,library:model.library,bundle:first.hash,replay:second.hash,kernel:bundle.manifest.sha256},null,2)+'\n');
