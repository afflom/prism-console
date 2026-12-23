import {stagePlan} from '../verifier/release-handoff.mjs';
import {partitionLengths} from '../verifier/browser-release.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {sourcePath} from './runtime.mjs';
function read(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const image=JSON.parse(raw),script=image.assets['/manager-app.js'].bodyText;
 const plan=script.match(/^const partitionPlan=.*$/m)[0];
 const split=new Function(plan+'\n'+script.slice(script.indexOf('function stageParts('),script.indexOf('const identityPolicy='))+'return stageParts')();
 const source=JSON.parse(image.assets[sourcePath].bodyText);
 assert.ok(plan.includes(JSON.stringify(source.graph.authoring.partitions)));
 return {image,script,split};
}
const path='/manager-app.js';
const old=read('successor-policy','9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a');
const pin='91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2';
const current=read('authority-parts',pin);
const prior=Buffer.from(old.script);
assert.ok(old.split(path,prior,38000)[5].toString().endsWith('uor://uor.foun'));
assert.ok(current.split(path,prior,38000)[6].toString().startsWith('uor://uor.foundation'));
let count=0;
for(const width of [38000,38500]){
 for(const uri of ['uor://uor.foundation','uor://uor.foundation2','UoR://private-example','uor://prism','uor://user_1']){
  for(let i=1;i<uri.length;i++){
   const raw=Buffer.from(' '.repeat(width-i-2)+'é'+uri+'/path');
   const pieces=current.split(path,raw,width);
   assert.ok(Buffer.concat(pieces).equals(raw));
   assert.deepEqual(pieces.map(p=>p.length),partitionLengths(path,raw,width,false,true));
   assert.equal(pieces.length,2);
   assert.equal(pieces[1].toString(),uri+'/path');
   count++;
  }
 }
 const raw=Buffer.from(current.script);
 const pieces=current.split(path,raw,width);
 assert.ok(Buffer.concat(pieces).equals(raw));
 assert.ok(pieces.every(p=>p.length<=width&&new TextDecoder('utf8',{fatal:true}).decode(p).length));
 const names=s=>s.match(/uor:\/\/[\w.-]*/ig)??[];
 assert.deepEqual(pieces.flatMap(p=>names(p.toString())),names(current.script));
}
assert.throws(()=>current.split(path,Buffer.from('uor://private-example/'),10),/indivisible/);
for(const {image,split,script} of [old,current]){
 const staged=stagePlan(Buffer.from(JSON.stringify(image))).parts.get(path);
 const expected=split(path,Buffer.from(script),38000);
 assert.equal(staged.length,expected.length);
 staged.forEach(({part},i)=>assert.ok(part.equals(expected[i])));
}
assert.equal(runtimeReview(current.image).bundleSha256,pin);
for(const field of ['prefix','alphabet']){
 const changed=structuredClone(current.image);
 const asset=changed.assets[sourcePath],source=JSON.parse(asset.bodyText);
 source.graph.authoring.partitions.files.at(-1).steps.at(-1)[field]='';
 asset.bodyText=JSON.stringify(source);
 assert.throws(()=>runtimeReview(changed),assert.AssertionError);
}
console.log(count,'authority boundaries preserved, including private and lookalike names');
