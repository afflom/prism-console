// Isolated OAuth model experiment. Never rewrite the production image.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const raw=readFileSync('build/publisher-studio-review.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),'574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660');
const pack=x=>Buffer.from(JSON.stringify(x));
const current='https://prism.uor.foundation',origin='https://bridge.test';
const local=x=>JSON.parse(JSON.stringify(x).replaceAll(current,origin));
const edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json',oauth='/artifacts/oauth-protocol-model.json';
const doc=JSON.parse(raw),host=await loadHost(doc.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(doc.assets[p].bodyText));
source.models[oauth]=local(source.models[oauth]);
for(const key of ['oauth.resourceIndicator','oauth.authorize','oauth.exchange','ingress.client','ingress.authorize',
                  'rpc.authenticationRequired','edge.response']){
 const old=source.runtime.services[key];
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
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,200));
 return r.structuredContent.bundle;
}
const peer=process.argv.includes('--peer');
let compiler=wasmBytes;
if(peer){
 // Project a compiler whose interop check pins only the isolated audience.
 // Its input must still match the previous compiler until that step completes.
 const key='compiler.edgeHost',plan=source.runtime.services[key];
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 if(fn.layouts)assert.deepEqual(fn.layouts,[layout()]);
 const guard=plan.output.checks.find(c=>c.error==='INVALID_INTEROP_POLICY');
 const required=guard.unless.$equal[1].$canonical.$data;
 assert.deepEqual(required,source.runtime.interop);
 required.audience=origin;
 if(fn.layouts)fn.layouts=[layout()];
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 compiler=Buffer.from((await build(wasmBytes)).wasmBase64,'base64');
 source.runtime.interop.audience=origin;
 assets.set(sourcePath,{body:pack(source)});
}
const child=await build(compiler);
assert.ok(pack(child).length<8388608);
console.log(sha(pack(child)),pack(child).length);
assert.ok(pack(await build(Buffer.from(child.wasmBase64,'base64'))).equals(pack(child)));
writeFileSync(peer?'build/isolated-peer.json':'build/isolated-oauth.json',pack(child));
