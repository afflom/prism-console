// Resolve typed application data in the model. Expansion now only renders
// text, integers or JSON. No application identity is needed for that step.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {loadHost,boot,sourcePath} from '../tests/runtime.mjs';
const raw=readFileSync('build/diagnostics-child.json');
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),'1e2bd152ac9263009e9005980b82188e65a5d955732930051d140fa2254a1b5c');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(parent.assets[p].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,k=lib.kernel;
const slot=name=>{
 const matches=k.functions.flatMap((f,j)=>f.service==='compiler.'+name?[j]:[]);
 assert.equal(matches.length,1);return matches[0];
};
const inputs=k.functions[slot('modelInput')],input=rules[inputs.service];
const catalog=rules['compiler.intrinsicCatalog'];
const operators=catalog.output.$let[1].$with[0].$data.operators;
const model=operators.$model.body[2];
assert.deepEqual(Object.keys(model),['text','number','document','context','contracts','exports']);
const projections={context:'agentContext',contracts:'resourceContracts',exports:'moduleExports'};
inputs.observers={};
for(const [kind,name] of Object.entries(projections)){
 const n=slot(name),fn=k.functions[n];
 assert.equal(fn.action,'result');assert.equal(fn.kinds,'pv');
 assert.deepEqual(k.types[fn.type],[['i32','i32'],[]]);
 assert.deepEqual(model[kind],['json_parse',['serialize',kind]]);
 inputs.observers[kind]={target:n+k.imports.length,signature:'v',result:'checkedParts'};
 delete model[kind];
}
model.document=['json_parse',['bindingText','value']];
const selection={$input:'selection'},kind={$get:[selection,'kind']};
const doc=value=>({kind:'document',value:{$json:value}});
let project={$branch:[{$equal:[kind,'document']},doc({$get:[selection,'value']}),selection]};
for(const key of Object.keys(projections).reverse()){
 project={$branch:[{$equal:[kind,key]},doc({$observe:[key,{$input:'source'}]}),project]};
}
input.output.value={$let:[['selection',input.output.value],project]};
for(const name of ['modelInput','intrinsicCatalog']){
 const fn=k.functions[slot(name)];
 fn.layouts=[host.blake3Hex(Buffer.from(canonical(rules[fn.service])))];
 console.log(fn.service,fn.layouts[0]);
}
const plans=Object.fromEntries(Object.entries(operators).filter(([,v])=>['plan','relation','field','adapter'].includes(v.form)));
console.log('Plans',sha(canonical(plans)));
if(process.argv.includes('--inspect'))process.exit(0);
source.library='blake3:'+host.blake3Hex(pack(lib));
const inputsForBuild=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
const compile=async(doc,assets)=>{
 const send=await boot(host,Buffer.from(doc.wasmBase64,'base64'),assets);
 const r=await send({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 const {bundle,releaseReady}=r.structuredContent;
 assert.equal(releaseReady,false);
 for(const [path,{body}] of inputsForBuild)assert.equal(sha(bundle.assets[path].bodyText),sha(body));
 return bundle;
};
const child=await compile(parent,inputsForBuild);
console.log('Model value child',sha(pack(child)),child.manifest.sha256);
const d=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
const repeat=await compile(child,d.assets);
assert.equal(sha(pack(repeat)),sha(pack(child)));
console.log('Cold rebuild matched');
writeFileSync('build/values-child.json',pack(child));
