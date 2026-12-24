// Project just the OAuth and peer policies, before isolating the ledger.
// An independent traversal in tests/combined-origin-review.mjs checks the result.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {combinedModel} from './combined-model.mjs';
import {selectedOrigin} from '../verifier/combined-origin.mjs';
const args=process.argv.slice(2),custom=args.includes('--model');
const readers=new Map([
 ['--reader-signing',{seedPath:'build/reader-signing.json',candidate:'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0'}],
 ['--enrollment',{seedPath:'build/enrollment.json',candidate:'3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1'}],
 ['--combined-enrollment',{seedPath:'build/combined-enrollment.json',candidate:'54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a'}],
 ['--shared-enrollment',{seedPath:'build/shared-enrollment.json',candidate:'5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2'}],
 ['--reader-owner',{seedPath:'build/reader-owner.json',candidate:'9b0920a0a5de29159a560c85a4247cc49bd34400378dcd3c893252b8941ca44d'}],
 ['--reader-session',{seedPath:'build/reader-session.json',candidate:'1638ad93aa9a87d2f4b65af26700d7ee5d173b4d4cb074dceca9cde7bd57cf51'}],
 ['--reader-reset',{seedPath:'build/reader-reset.json',candidate:'ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241'}]
]);
// A new release image can be projected before it has a named fixture.
// The reviewer supplies its digest and the origin model digest separately.
if(args[0]==='--candidate'){
 assert.equal(args.length,7,'Expected --candidate IMAGE SHA256 --model MODEL SHA256 OUTPUT');
 assert.equal(args[3],'--model');
 assert.match(args[2],/^[a-f0-9]{64}$/);
 const [seedPath,candidate]=args.splice(1,2);
 readers.set('--candidate',{seedPath,candidate});
}
const reader=readers.get(args[0]);
if(reader)assert.ok(custom,'Reader image requires a reviewed model');
if(custom){
 assert.ok(reader||args[0]==='--combined-browser');
 assert.equal(args[1],'--model');
 assert.equal(args.length,5);
}
const {seedPath,boundPath,candidate,originOnly}=reader??selectedOrigin(custom?args.slice(0,1):args);

const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync(seedPath);
assert.equal(sha(raw),candidate);
const model=custom?combinedModel(args[2],args[3]):combinedModel('tests/replay-bound-origin.json',
 '4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90');
const {origin,peerAudience,client}=model;
const current='https://prism.uor.foundation';
const pack=x=>Buffer.from(JSON.stringify(x));
const local=x=>JSON.parse(JSON.stringify(x).replaceAll(current,origin));
const discovery=prior=>({...local(prior),jwks_uri:origin+model.openid.jwksPath});
const edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json',oauth='/artifacts/oauth-protocol-model.json';
const doc=JSON.parse(raw),host=await loadHost(doc.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(doc.assets[p].bodyText));
source.models[oauth]=local(source.models[oauth]);
source.models[oauth].selfClientMetadata=client;
for(const key of ['oauth.resourceIndicator','oauth.authorize','oauth.exchange','ingress.client','ingress.authorize',
                  'rpc.authenticationRequired','edge.response','protocol.replay']){
 const old=source.runtime.services[key];
 if(key==='protocol.replay'){
   const text=JSON.stringify(old);
   assert.equal(text.split(current).length,3);
   assert.ok(text.includes('"oauth.resourceIndicator","'+current+'/mcp/"'));
   assert.ok(text.includes('"authorizationServerMetadata","issuer"]},"'+current+'"'));
 }
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=x=>host.blake3Hex(Buffer.from(canonical(x)));
 if(fn.layouts)assert.deepEqual(fn.layouts,[layout(old)],key);
 source.runtime.services[key]=local(old);
 if(fn.layouts)fn.layouts=[layout(source.runtime.services[key])];
}
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
async function build(bytes){
 const send=await boot(host,bytes,assets);
 const r=await send({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 return r.structuredContent.bundle;
}
// Project a compiler whose interop check pins only the isolated audience.
// Its input must still match the previous compiler until that step completes.
const key='compiler.edgeHost',plan=source.runtime.services[key];
const fn=lib.kernel.functions.find(f=>f.service===key);
const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
if(fn.layouts)assert.deepEqual(fn.layouts,[layout()]);
const guard=plan.output.checks.find(c=>c.error==='INVALID_INTEROP_POLICY');
const required=guard.unless.$all.at(-1).$equal[1].$canonical;
const expected=structuredClone(source.runtime.interop);
{
  assert.equal(expected.audience,current);
  for(const name of ['maxAgeSeconds','decisions','exchange'])expected[name]={$get:[{$input:'peer'},name]};
}
assert.deepEqual(required,expected);
required.audience=peerAudience;
{
  const issuer=plan.output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY');
  const pinned=issuer.unless.$all.at(-1).$equal[1].$canonical;
  assert.deepEqual(pinned.$data,source.runtime.issuer.discovery);
  pinned.$data=discovery(pinned.$data);
}
if(fn.layouts)fn.layouts=[layout()];
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const compiler=Buffer.from((await build(wasmBytes)).wasmBase64,'base64');
source.runtime.interop.audience=peerAudience;
source.runtime.issuer.discovery=discovery(source.runtime.issuer.discovery);
assets.set(sourcePath,{body:pack(source)});
const child=await build(compiler);
const bytes=pack(child);
if(!custom)assert.equal(sha(bytes),originOnly);
assert.ok(bytes.length<8388608);
assert.ok(pack(await build(Buffer.from(child.wasmBase64,'base64'))).equals(bytes));
assert.deepEqual(JSON.parse(child.assets['/oauth/client-metadata.json'].bodyText),client);
writeFileSync(custom?args[4]:boundPath,bytes,{flag:'wx',mode:0o600});
console.log(sha(bytes),bytes.length);
