// Install the reviewed authoring surface once on the original 24-function parent.
// No implementation of the five projected services is carried into this seed.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
function pinned(f,pin){
 const bytes=readFileSync(f);
 assert.equal(sha(bytes),pin);
 return JSON.parse(bytes);
}
const parent=pinned('../contracts/build/bundle.json','c68338621556f3b628ae3956f52fa14f74600984a743bb04e13c54f41b8d1f04');
const registry=pinned('build/bundle.json','133c7da799c1d0af0d3702621d08a149d862807d9a466a93e12a447e81fd0390');
const library='/artifacts/prism-runtime-library.json',ui='/artifacts/console-ui-model.json';
const [source,template]=[parent,registry].map(b=>JSON.parse(b.assets[sourcePath].bodyText));
const lib=JSON.parse(parent.assets[library].bodyText);
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const key=text=>host.blake3Hex(Buffer.from(text));
assert.equal(lib.kernel.functions.filter(f=>!f.derive).length,24);
for(const [slot,name] of [[496,'compiler.intrinsicCatalog'],[796,'compiler.installProjection']]){
 const fn=lib.kernel.functions[slot];
 assert.equal(fn.service,name);
 const recipe=template.runtime.services[name];
 fn.layouts=[key(canonical(recipe))];
 source.runtime.services[name]=recipe;
}
source.graph.contextSchema.properties.edits.items.allOf=template.graph.contextSchema.properties.edits.items.allOf;
source.models[ui].document=template.models[ui].document;
const pack=obj=>Buffer.from(JSON.stringify(obj));
source.library='blake3:'+key(pack(lib));
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
const run=await boot(host,Buffer.from(parent.wasmBase64,'base64'),inputs);
const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
const {bundle,releaseReady}=result.structuredContent;
assert.equal(releaseReady,false);
assert.equal(bundle.assets[sourcePath].bodyText,JSON.stringify(source));
assert.equal(bundle.assets[library].bodyText,JSON.stringify(lib));
console.log('One installation',sha(pack(bundle)),bundle.manifest.sha256);
writeFileSync('build/combined.json',pack(bundle));
