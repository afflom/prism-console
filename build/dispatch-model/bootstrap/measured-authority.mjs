import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

import {installAuthorityControls} from './authority-controls.mjs';
const input='build/measured-wide.json',out='build/authority-scoped.json';
const pack=x=>Buffer.from(JSON.stringify(x));
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync(input);
assert.equal(sha(raw),'823780b8452775f748c4dd0cf7500484220cd2263b4860e4b4cc11025443c895');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
installAuthorityControls(source,lib,host);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
async function build(bytes,portable=false){
 const r=await (await boot(host,bytes,assets,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,280));
 assert.equal(r.structuredContent.releaseReady,false);
 return r.structuredContent.bundle;
}
// Only the next kernel understands the extra directory fields.
const policy=source.runtime.directory;
source.runtime.directory=JSON.parse(base.assets[sourcePath].bodyText).runtime.directory;
assets.set(sourcePath,{body:pack(source)});
const bridge=await build(wasmBytes);
source.runtime.directory=policy;
assets.set(sourcePath,{body:pack(source)});
const first=await build(Buffer.from(bridge.wasmBase64,'base64'));
const kernel=Buffer.from(first.wasmBase64,'base64');
const bundle=await build(kernel);
assert.ok(first.wasmBase64===bundle.wasmBase64);
const child=pack(bundle);
assert.equal(sha(child),'a12a422aaf219fe8e9033e98049c45484a012707a96f4d8c3f459bd427936c96');
assert.ok(child.length<8388608);
console.log(sha(child),child.length,8388607-child.length);
assert.ok(pack(await build(kernel,true)).equals(child),'Portable rebuild drift');
writeFileSync(out,child,{flag:'wx'});
