// Offline reproduction of a reviewed seed. Changes to a model produce a separate output.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadHost,boot,sourcePath} from '../tests/runtime.mjs';
const seedBytes=fs.readFileSync(process.argv[2]||'build/bundle.json');
const pins=JSON.parse(fs.readFileSync('verifier/policy.json'));
assert.equal(createHash('sha256').update(seedBytes).digest('hex'),pins.seedSha256,'Unreviewed seed');
const seed=JSON.parse(seedBytes);
const lib='/artifacts/prism-runtime-library.json';
const model=JSON.parse(fs.readFileSync(process.argv[3]||'models/workspace.json'));
model.library=pins.library;
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
const inputs=new Map([[lib,{body:Buffer.from(seed.assets[lib].bodyText)}],[sourcePath,{body:Buffer.from(JSON.stringify(model))}]]);
const call=await boot(host,Buffer.from(seed.wasmBase64,'base64'),inputs);
const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
const {bundle,bundleBlake3}=result.structuredContent;
const payload=Buffer.from(JSON.stringify(bundle));
assert.ok(WebAssembly.validate(Buffer.from(bundle.wasmBase64,'base64')));
assert.equal('blake3:'+host.blake3Hex(payload),bundleBlake3);
if(process.argv[3]) {
 const target='build/fork-'+bundleBlake3.slice(7)+'.json';
 fs.writeFileSync(target,payload,{flag:'wx'});
 console.log(target);
}else {
 assert.ok(payload.equals(seedBytes),'Rebuild drifted from the reviewed seed');
 console.log('Rebuilt pinned candidate from the editable model',bundleBlake3);
}
