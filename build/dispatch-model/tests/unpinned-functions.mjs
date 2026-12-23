// Which functions of the open groups can still change without the review noticing?
// Changes each one in the library and in the served file together.
//   node tests/unpinned-functions.mjs [build/image.json] [part/of]
//   node tests/unpinned-functions.mjs build/transaction-editor.json --selection
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const [file='build/peer-address.json',slice='0/1']=process.argv.slice(2);
const selection=slice==='--selection',[part,of]=selection?[0,1]:slice.split('/').map(Number);
assert.ok(Number.isInteger(part)&&part>=0&&part<of,'Bad part');
const bundle=JSON.parse(fs.readFileSync(file)),libraryPath='/artifacts/prism-runtime-library.json',jobs=[];
for(const {path,rows} of runtimeReview(bundle).callbacks.modules){
 const text=bundle.assets[path].bodyText,lines=text.split('\n');
 const functions=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>n.declaration??n).filter(n=>n.type==='FunctionDeclaration');
 for(const row of rows.filter(r=>r.classification.category==='model-target')){
  if(selection&&!['rekorPostJson','DELEGATION_LEDGER_SUFFIX'].includes(row.entry))continue;
  const found=new Set();
  for(const c of row.callbacks){const at=lines.slice(0,c.line-1).reduce((n,l)=>n+l.length+1,0)+c.column,owner=functions.find(n=>n.start<=at&&at<n.end);if(owner)found.add(owner)}
  for(const node of found)jobs.push({path,text,group:row.entry,node});
 }
}
let count=0,open=0;
for(const [i,{path,text,group,node}] of jobs.entries()){
 if(i%of!==part)continue;
 count++;
 const head=text.slice(node.start,node.body.start+1),swap=t=>{assert.equal(t.split(head).length,2,node.id.name);return t.replace(head,()=>head+'void 7;')};
 const library=JSON.parse(bundle.assets[libraryPath].bodyText),driver=library.drivers[path==='/manager-app.js'?'controller':'edgeHost'],at=driver.findIndex(x=>typeof x==='string'&&x.includes(head));
 assert.ok(at>=0,node.id.name);driver[at]=swap(driver[at]);
 const altered={...bundle,assets:{...bundle.assets,[path]:{...bundle.assets[path],bodyText:swap(text)},[libraryPath]:{...bundle.assets[libraryPath],bodyText:JSON.stringify(library)}}};
 if(selection){
   assert.throws(()=>runtimeReview(altered),/Changed release helper/,node.id.name);
   continue;
 }
 try{runtimeReview(altered);open++;console.log(group,node.id.name,Buffer.byteLength(text.slice(node.start,node.end)))}catch{}
}
if(selection)assert.equal(count,12);
console.log(open,'of',count,'functions can change unnoticed');
