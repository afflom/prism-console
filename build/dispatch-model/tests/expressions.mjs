import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {assertPlanCatalog} from '../verifier/expressions.mjs';
import {loadHost,boot,sourcePath} from './runtime.mjs';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const wasm=Buffer.from(bundle.wasmBase64,'base64');
const library='/artifacts/prism-runtime-library.json';
const original=JSON.parse(bundle.assets[sourcePath].bodyText);
const catalog=source=>source.runtime.services['compiler.intrinsicCatalog'].output.$data;
const data=catalog(original),nodes=assertPlanCatalog(data);
assert.equal(data.operators.$let.error,'INVALID_BINDINGS');
const bad={
 extraOperand:c=>c.operators.$input.body=['str_concat',0,0,2,[0,0]],
 unknown:c=>c.operators.$input.body=['call',0],
 rawText:c=>c.operators.$input.body='local.get 0',
 unwritten:c=>c.operators.$input.body=['bind','row'],
 invalidName:c=>c.operators.$input.body=['bind',0,0],
 operand:c=>c.operators.$input.body=['operand',-1],
 malformedChoice:c=>c.operators.$input.body=['matchBinding','name',{}],
 badPort:c=>c.ports.str_concat.signature[0].push('i32'),
 malformedRelation:c=>c.operators.$find.step=['repeat',1],
 adapter:c=>c.adapterInputs.v=['json_new_obj',1],
 missingTag:c=>delete c.adapterResults.value,
 scratch:c=>c.requiredField=['scratchRead','0',0],
 oversized:c=>c.traversal=['sequence',...Array(65).fill(0)],
 untrustedField:c=>c.operators.$optional.form='plan',
 overflow:c=>c.each.initial=2147483648,
 badChild:c=>c.adapterResults.replay=['ifBound','index',{}],
};
for(const [name,change]of Object.entries(bad)){
 const copy=structuredClone(data);change(copy);
 assert.throws(()=>assertPlanCatalog(copy),{name:'AssertionError'},name);
}
const checks=[];
for(const portable of [false,true]){
 for(const name of ['extraOperand','adapter','malformedRelation']){
   const source=structuredClone(original);
   bad[name](catalog(source));
   const assets=new Map([[sourcePath,{body:Buffer.from(JSON.stringify(source))}],[library,{body:Buffer.from(bundle.assets[library].bodyText)}]]);
   const call=await boot(host,wasm,assets,portable);
   const result=await call({action:'rebuild_workspace',context:{view:'model'}});
   assert.equal(result.isError,true,name);
   assert.equal(result.structuredContent.code,'UNREVIEWED_COMPILER_LAYOUT',name);
   checks.push({portable,name,code:result.structuredContent.code});
 }
}
fs.writeFileSync('build/expressions-report.json',JSON.stringify({bundleSha256:createHash('sha256').update(raw).digest('hex'),nodes,rejected:Object.keys(bad),checks},null,2));
console.log(nodes,'nodes checked,',Object.keys(bad).length,'invalid programs rejected independently and',checks.length,'altered catalogs rejected across both engines.');
