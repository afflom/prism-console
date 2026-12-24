// Start the proposed Wasm with the archived translator. Probe compilation
// separately from directory access, which uses a different binding on 1.51.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {publisherResolver} from './publisher-resolver.mjs';
import {imageFile,reportPrefix} from '../verifier/publisher-images.mjs';
import {capturedPosts} from './fixtures.mjs';
const raw=readFileSync(imageFile);
const fixture=await publisherResolver(raw,globalThis.fetch,false);
const send=await fixture.open('parent');
globalThis.gc?.();
const msg={jsonrpc:'2.0',id:1,method:'tools/call',
 params:{name:'prism_compile',arguments:{action:'rebuild_workspace',context:{view:'bundle'}}}};
const r=await send('/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(msg)});
assert.equal(r.status,200);
const reply=await r.json();
assert.equal(reply.id,msg.id);
assert.ok(!reply.error&&!reply.result.isError);
const {bundle,releaseReady}=reply.result.structuredContent;
assert.equal(releaseReady,false);
assert.ok(Buffer.from(JSON.stringify(bundle)).equals(raw));
assert.deepEqual(fixture.unknown,[]);
assert.equal(capturedPosts.length,0);
const {bundleSha256,parentTranslator,kernelSha256}=fixture.summary;
const result={bundleSha256,parentTranslator,kernelSha256,rebuiltBytes:raw.length,
  ledgerWrites:0,releaseReady,hostedInstallationVerified:false};
writeFileSync(reportPrefix+'parent-compile-report.json',JSON.stringify(result,null,2)+'\n');
console.log(result);
