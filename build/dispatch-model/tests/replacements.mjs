import {verifyReplacements,replacements} from '../bootstrap/replacements.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const doc=JSON.parse(fs.readFileSync('build/bundle.json'));
const {kernel}=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText);
verifyReplacements(kernel);
let cases=0;
for(const slot of replacements.keys()){
 for(const change of [
   (k,f,id)=>k.exports.push(['stale',0,id]),
   (k,f,id)=>k.functions.find(x=>x.body).body+='\ncall '+id,
   (k,f,id)=>Object.values(k.functions.find(x=>x.observers).observers)[0].target=id,
   (k,f,id)=>{f.destinations={test:{target:id}}},
   (_,f)=>{f.type=3},
   (_,f)=>{f.service='compiler.intrinsicCatalog'},
   (_,f)=>{f.body='unreachable'},
   (_,f)=>{f.fragments=['nop']}
 ]){
   const altered=structuredClone(kernel);
   change(altered,altered.functions[slot],slot+kernel.imports.length);
   assert.throws(()=>verifyReplacements(altered),{name:'AssertionError'});
   cases++;
 }
}
assert.equal(cases,240);
console.log('Rejected',cases,'invalid private function replacements.');
