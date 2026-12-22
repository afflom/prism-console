// Partition the public operating document at existing object boundaries.
// No changes to the model, the maximum literal size, or external interfaces.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {capacity} from '../tests/plan-capacity.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/relation-child.json');
assert.equal(sha(raw),'125c8e2888d69f82bcb5a4e9b814a9c7f145a93d332ce79824fd6b1530435f61');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions,pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[153,466,490];
for(const n of slots)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input});
const get=op('$get'),eq=op('$equal'),when=op('$branch'),merge=op('$with'),omit=op('$without');
const parts=['workspaceShape','workspaceAuthoring'];
const service=rules['compiler.modelInput'].output,checks=service.checks[0].unless.$all;
const key=i('name'),graph=get(i('source'),'graph');
for(const name of parts){
 const test=eq(key,name);
 checks[0].$any.push(test);
 checks.push({$any:[{$not:test},eq(i('service'),'resource.resolve')]});
}
const selection=service.value.$let[0];
selection[1]=when(eq(key,parts[0]),{kind:'document',value:omit(graph,'authoring')},
 when(eq(key,parts[1]),{kind:'document',value:get(graph,'authoring')},selection[1]));
const core=service.value.$let[1].$branch[1].value;
assert.equal(core.$json.$observe[0],'context');
core.$json=omit(core.$json,'workspaceGraph');
function change(service,accept,replace){
 let count=0;
 function walk(x){
   if(!x||typeof x!=='object')return x;
   if(accept(x)){count++;return replace(x)}
   for(const key of Object.keys(x))x[key]=walk(x[key]);
   return x;
 }
 walk(rules[service]);assert.equal(count,1);
}
change('compiler.planeDocument',x=>x.$let?.[0]?.[0]==='derived'&&x.$let[0][1].$observe?.[0]==='context',x=>{
 const code=x.$let[1].$branch[2].$let[2].$flatMap.from;
 const first=code[0][0].literal,root=get(i('document'),'workspaceGraph');
 first.$json=omit(first.$json,'workspaceGraph');
 code.splice(2,0,['document',{literal:'workspaceGraph'},{literal:{$json:omit(root,'authoring')}},'parse','put',
   'document',{literal:'workspaceGraph'},'get',{literal:'authoring'},{literal:{$json:get(root,'authoring')}},'parse','put']);
 return x;
});
function update(n){
 const fn=links[n];fn.layouts=[pin(rules[fn.service])];console.log(n,fn.service,fn.layouts[0]);
}
update(466);update(490);
const intermediate=pack(source),intermediateLib=pack(lib);
change('resource.resolve',x=>x.$model==='operatingContext',x=>merge(x,{workspaceGraph:merge({$model:parts[0]},{authoring:{$model:parts[1]}})}));
update(153);
if(process.argv.includes('--compile')){
 await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,[466,490]);
 process.exit(process.exitCode??0);
}
async function generate(doc,root,payload){
 root.library='blake3:'+host.blake3Hex(payload);
 const inputs=new Map([[sourcePath,{body:pack(root)}],[library,{body:payload}]]);
 const run=await boot(host,Buffer.from(doc.wasmBase64,'base64'),inputs);
 const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 if(result.isError)throw Error(JSON.stringify(result.structuredContent).slice(0,220));
 const {bundle,releaseReady}=result.structuredContent;
 assert.equal(releaseReady,false);
 assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(root)));
 assert.equal(sha(bundle.assets[library].bodyText),sha(payload));
 console.log('Build',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
 return bundle;
}
const installer=await generate(parent,JSON.parse(intermediate),intermediateLib);
globalThis.gc?.();
const seed=await generate(installer,source,pack(lib));
const metrics=capacity(pack(seed));
assert.ok(metrics.largest<60000);
assert.equal(seed.assets['/artifacts/agent-operating-context.json'].bodyText,parent.assets['/artifacts/agent-operating-context.json'].bodyText);
console.log(metrics);
writeFileSync('build/context-parts-seed.json',pack(seed));
