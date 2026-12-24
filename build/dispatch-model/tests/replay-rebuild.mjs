// Independent cold recompilation of the same image without publisher state.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
const signal=process.argv.includes('--signal');
const raw=readFileSync(signal?'build/common-signal.json':'build/common-replay.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),signal?'ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501':'d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01');
const image=JSON.parse(raw);
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets:inputs}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const send=await boot(host,Buffer.from(image.wasmBase64,'base64'),inputs,portable);
 const {structuredContent:result,isError}=await send({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!isError,result.code);
 assert.equal(result.releaseReady,false);
 assert.ok(Buffer.from(JSON.stringify(result.bundle)).equals(raw));
 console.log(portable?'Portable':'Native','reproduced',raw.length);
}
// A policy-only change must not compile against the existing dispatch guard.
const path='/artifacts/prism-workspace-source.json',source=JSON.parse(image.assets[path].bodyText);
source.runtime.edgeDispatch.replay.effects.fetch_ipns.run='host';
inputs.set(path,{body:Buffer.from(JSON.stringify(source))});
const run=await boot(host,Buffer.from(image.wasmBase64,'base64'),inputs);
const denied=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.equal(denied.isError,true);
assert.equal(denied.structuredContent.code,'INVALID_RELEASE_SELECTION');
console.log('Changed replay rule refused by compiler');
