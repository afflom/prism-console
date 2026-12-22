// Use named range operators and ordered argument lists for the resident range compiler.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/recovery-child.json');
assert.equal(sha(raw),'b39056e0a860806fc2c1b7d55427e190e3cdf3c89508b01b3604cda21af70d5e');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions,pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[510];
for(const n of slots)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
const planner=rules['compiler.rangePlan'].output;
assert.equal(links[510].service,'compiler.rangePlan');
let converted=0,accesses=0;
function compact(x){
 if(!x||typeof x!=='object')return x;
 if(Array.isArray(x.rows)){
   x.rows=x.rows.map(r=>{
     assert.equal(typeof r.op,'string');
     assert.ok(Object.keys(r).every(k=>['op','args','value'].includes(k)));
     if(Object.hasOwn(r,'args'))assert.ok(r.args.length>0);
     converted++;
     return Object.hasOwn(r,'value')?[r.op,r.args??[],r.value]:[r.op,r.args??[]];
   });
   return x;
 }
 if(x.$get?.[0]?.$input==='node'){
   const n=['op','args','value'].indexOf(x.$get[1]);
   assert.ok(n>=0&&x.$get.length===2);accesses++;
   return {$item:[{$input:'node'},n]};
 }
 for(const k of Object.keys(x))x[k]=compact(x[k]);
 return x;
}
compact(planner);
assert.deepEqual([converted,accesses],[5161,55]);
for(const n of slots){
 const fn=links[n];fn.layouts=[pin(rules[fn.service])];console.log(n,fn.service,fn.layouts[0]);
}
if(process.argv.includes('--pin'))process.exit(0);
if(process.argv.includes('--compile')){
 await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,slots);
 process.exit(process.exitCode??0);
}
source.library='blake3:'+host.blake3Hex(pack(lib));
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
async function build(doc,assets=inputs){
 const run=await boot(host,Buffer.from(doc.wasmBase64,'base64'),assets);
 const response=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,310));
 const {bundle,releaseReady}=response.structuredContent;
 assert.equal(releaseReady,false);
 assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(assets.get(sourcePath).body));
 assert.equal(sha(bundle.assets[library].bodyText),sha(assets.get(library).body));
 console.log('Generated',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
 return bundle;
}
const first=await build(parent);
globalThis.gc?.();
const seed=await build(first);
assert.equal(first.manifest.sha256,seed.manifest.sha256);
assert.ok(seed.assets['/manager-app.js'].bodyText.includes('function recoveredPrivatePart('));
assert.ok(pack(seed).length<8388608);
writeFileSync('build/range-rows-seed.json',pack(seed));
