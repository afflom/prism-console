// Independent cold recompilation of the same image without publisher state.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
const raw=readFileSync('build/common-host.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6');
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
