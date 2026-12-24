// Only touch complete functions inside static driver segments. The host
// imports, issuer bindings and draft signing projections remain verbatim.
import {compactBrowser} from './compact-browser.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
export function compactEdgeScopes(text,drivers){
 const sections={2:drivers[0].split('@prism:host@')[0],
   4:drivers[2].split('@prism:issuerBindings@')[1].split('@prism:draftSigning@')[0],6:drivers[3]};
 const originals={...sections};
 const result=compactBrowser(text,sections,['browserConsent','runConsentDialog','renderPublisherView','renderBootstrapAnchorHtml']);
 for(const [slot,index] of [[0,2],[2,4],[3,6]]){
   assert.equal(drivers[slot].split(originals[index]).length,2);
   drivers[slot]=drivers[slot].replace(originals[index],()=>sections[index]);
 }
 return result;
}
if(import.meta.main){
 const raw=readFileSync('build/compact-browser.json');
 assert.equal(sha(raw),'5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d');
 const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
 const host=await loadHost(base.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 const {compact,reverse}=compactEdgeScopes(base.assets[edge].bodyText,lib.drivers.edgeHost);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const run=await boot(host,wasmBytes,assets);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 const {bundle}=r.structuredContent;
 assert.ok(bundle.wasmBase64===base.wasmBase64);
 assert.ok(bundle.assets[edge].bodyText===compact);
 console.log(sha(pack(bundle)),measureEvidenceCapacity(bundle));
 writeFileSync('build/compact-edge.json',pack(bundle));
 writeFileSync('build/compact-edge-map.json',pack(reverse));
}
