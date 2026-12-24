// Compose the reviewed signing-machine image with the account transform
// before the final size pass. Do not emit an oversized intermediate image.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {installAccountProfile} from './account-profile.mjs';
import {accountProfileProgram} from '../verifier/account-profile.mjs';
import {installSharedLookups,narrow,wide} from './shared-lookups.mjs';
import {installAccountControl} from './account-control.mjs';
import {installReleaseTrust} from './release-trust.mjs';
import {requireExactFields} from './identity-fields.mjs';
import {hardenProviderReads} from './provider-ownership.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

const [input,out,variant]=process.argv.slice(2);
assert.ok(process.argv.length===5&&["--gap-control","--ownership","--ownership-wide","--identity-fields","--release-trust","--account-control","--release-eligibility","--account-eligibility"].includes(variant));
const corrected=variant!=="--gap-control",eligible=variant.endsWith("-eligibility"),control=variant.startsWith("--account-"),trust=control||variant.startsWith("--release-"),exact=trust||variant==="--identity-fields",roomy=exact||variant==="--ownership-wide";
const pack=x=>Buffer.from(JSON.stringify(x));
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync(input);
assert.equal(sha(raw),'eafca4c1f87b56ba26d33b98de4db6a2b56e976df208fb164141b18cdd922803');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
installAccountProfile(source,lib,host);
if(corrected)hardenProviderReads(source,lib,host);
if(exact)requireExactFields(source,lib,host);
const revise=trust?installReleaseTrust(source,lib,host,eligible):()=>{};
if(control)installAccountControl(source,lib,host);
const changed=installSharedLookups(source,lib,host,roomy?wide:narrow);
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
revise();assets.set(sourcePath,{body:pack(source)});
const bundle=await build(kernel);
assert.ok(first.wasmBase64===bundle.wasmBase64);
assert.ok(bundle.assets['/manager-app.js'].bodyText.includes(accountProfileProgram(source)));
const child=pack(bundle);
assert.ok(child.length<8388608);
assert.equal(sha(child),eligible?(control?'9a4b15791f557a8fa68af4313e2b52fead33cf7688baa824c21ec66a68127e9b':'f844b1efbc220799567ba940bd39c5a02fbc678a49ee5b0bfd553c89c1a33625'):control?'d6caf9377d62b18078dc29c9561944f76e4cd7680d4f21a1238f248e1b22fb77':trust?'312b87db4509055024df3e7d85fff84d4e63872645d0ce50761f72e829c7b062':exact?'95154a6264e23e00b8c6fa115d8f8edace38ebb435b3c342df25ec52deb92cf0':roomy?'823780b8452775f748c4dd0cf7500484220cd2263b4860e4b4cc11025443c895':corrected?'1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef':'9aa52b4b15a1875f57430cd1eb7def39bf0a67becd327f20a115283a303d530b');
console.log(sha(child),child.length,8388607-child.length,Object.keys(changed).length);
assert.ok(pack(await build(kernel,true)).equals(child),'Portable rebuild drift');
writeFileSync(out,child,{flag:'wx'});
