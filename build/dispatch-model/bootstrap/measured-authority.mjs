import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

import {installAuthorityControls} from './authority-controls.mjs';
import {installDirectoryPolicy} from './directory-policy.mjs';
const variants=new Map([
 ['--directory-policy',['authority-eligible','directory-eligible',
   '732f305fd5b7afc76e43d848e09e530650d028a107abb90e23b8ec08aa75d802',
   '72430a8389e5e9df410c7aca56f64d8602649221f47c29a9a3e00ecc923b5cca']],
 [undefined,['measured-wide','authority-scoped',
   '823780b8452775f748c4dd0cf7500484220cd2263b4860e4b4cc11025443c895',
   'a12a422aaf219fe8e9033e98049c45484a012707a96f4d8c3f459bd427936c96']],
 ['--release-trust',['release-trust','authority-trust',
   '312b87db4509055024df3e7d85fff84d4e63872645d0ce50761f72e829c7b062',
   'a73709835045b131faa1153fe7d20b42389c3fd53f17d9ad537c9ebb9599dbf1']],
 ['--account-eligibility',['account-eligibility','authority-eligible',
   '9a4b15791f557a8fa68af4313e2b52fead33cf7688baa824c21ec66a68127e9b',
   '732f305fd5b7afc76e43d848e09e530650d028a107abb90e23b8ec08aa75d802']]
]);
assert.ok(process.argv.length<=3&&variants.has(process.argv[2]),'Unexpected authority variant');
const [parent,name,parentPin,childPin]=variants.get(process.argv[2]);
const input='build/'+parent+'.json';
const out='build/'+name+'.json';
const pack=x=>Buffer.from(JSON.stringify(x));
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync(input);
assert.equal(sha(raw),parentPin);
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
if(process.argv[2]==='--directory-policy')installDirectoryPolicy(source,lib,host);
else installAuthorityControls(source,lib,host);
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
assert.equal(sha(child),childPin);
assert.ok(child.length<8388608);
console.log(sha(child),child.length,8388607-child.length);
assert.ok(pack(await build(kernel,true)).equals(child),'Portable rebuild drift');
writeFileSync(out,child,{flag:'wx'});
