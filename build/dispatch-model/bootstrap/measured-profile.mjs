// Compose the reviewed signing-machine image with the account transform
// before the final size pass. Do not emit an oversized intermediate image.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {installAccountProfile} from './account-profile.mjs';
import {accountProfileProgram} from '../verifier/account-profile.mjs';
import {installSharedLookups} from './shared-lookups.mjs';
import {hardenProviderReads} from './provider-ownership.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

const [input,out,variant]=process.argv.slice(2);
assert.ok(process.argv.length===5&&["--gap-control","--ownership"].includes(variant));
const corrected=variant==="--ownership";
const pack=x=>Buffer.from(JSON.stringify(x));
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync(input);
assert.equal(sha(raw),'38e45931d5281e92d4acdf1f9dfe3209a80c015654152e213878167df0c9e633');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
installAccountProfile(source,lib,host);
if(corrected)hardenProviderReads(source,lib,host);
const changed=installSharedLookups(source,lib,host);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
async function build(bytes,portable=false){
 const r=await (await boot(host,bytes,assets,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,280));
 assert.equal(r.structuredContent.releaseReady,false);
 return r.structuredContent.bundle;
}
const first=await build(wasmBytes);
const kernel=Buffer.from(first.wasmBase64,'base64');
const bundle=await build(kernel);
assert.ok(first.wasmBase64===bundle.wasmBase64);
assert.ok(bundle.assets['/manager-app.js'].bodyText.includes(accountProfileProgram(source)));
const child=pack(bundle);
assert.ok(child.length<8388608);
assert.equal(sha(child),corrected?'851727026f01ce4a4e0d2d55790ea32d7f2d2cc4bbd978e5387ab144db2e17d8':'38ac09531fc27473580d7e29480aae1e1e5f589f8b22358f5bc518fc1be5a927');
console.log(sha(child),child.length,8388607-child.length,Object.keys(changed).length);
assert.ok(pack(await build(kernel,true)).equals(child),'Portable rebuild drift');
writeFileSync(out,child,{flag:'wx'});
