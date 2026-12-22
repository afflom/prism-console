// Exercise the emitted adapter without a network, ledger or signing key.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {cutSeed,partitionLengths,reviewProgram} from '../verifier/browser-release.mjs';
const raw=readFileSync('build/cuts-seed.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),cutSeed);
const {assets}=JSON.parse(raw);
const script=assets['/manager-app.js'].bodyText;
const source=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
assert.ok(script.includes(reviewProgram(source)));
assert.ok(script.includes('const CHUNK_SZ=partitionPlan.limit;'));
const lines=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>
 n.type==='FunctionDeclaration'&&n.id.name==='stageParts'||
 n.type==='VariableDeclaration'&&n.declarations[0].id.name==='partitionPlan');
assert.equal(lines.length,2);
const {stageParts,partitionPlan}=runInNewContext(lines.map(n=>script.slice(n.start,n.end)).join('\n')+'\n;({stageParts,partitionPlan})',{},{timeout:1000});
const media='/media/layers.mp3',index='/index.html';
assert.equal(partitionPlan.limit,38000);
let cases=0,parts=0;
function compare(path,bytes,limit=38000,binary=false){
 const input=Buffer.from(bytes);
 const expected=partitionLengths(path,input,limit,binary);
 const result=Array.from(stageParts(path,new Uint8Array(input),limit));
 assert.deepEqual(result.map(p=>p.length),expected);
 assert.ok(Buffer.concat(result).equals(input));
 cases++;parts+=result.length;
 return expected;
}
for(const [path,item] of Object.entries(assets)){
 const binary=typeof item.bodyText!=='string';
 compare(path,binary?Buffer.from(item.bodyBase64,'base64'):item.bodyText,38000,binary);
}
const files=cases,assetParts=parts;
assert.equal(files,42);
const text='aé漢🪐\ufeff\r\n🧪'.repeat(29);
for(let n=4;n<=96;n++)compare('/test',text,n);
for(let n=1;n<=64;n++)compare(media,Buffer.alloc(191,128),n,true);
for(const width of [37500,38000,38500]){
 for(const marker of ['<section id="prism-viewport-','<nav id="prism-favorites-dock"']){
   for(const delta of [-65,-1,0,1,35]){
     const prefix=' '.repeat(width+delta);
     compare(index,prefix+marker+'x">é</section>'+text,width);
   }
 }
}
assert.deepEqual(compare(index,'aaaaa<q>é😊',7),[5,5,4]);
assert.deepEqual(compare('/plain','aaaaa<q>é😊',7),[7,7]);
for(const limit of [0,-1,NaN,1.2,2**54])assert.throws(()=>stageParts(index,Buffer.of(1),limit),/Invalid/);
assert.throws(()=>stageParts(index,Buffer.from('<toolong>'),5),/indivisible/);
assert.throws(()=>stageParts('/plain',Buffer.from('😊'),3),/indivisible/);
assert.throws(()=>stageParts(index,Buffer.alloc(0),4),/Empty/);
partitionPlan.rules.text.push({op:'unsupported'});
assert.throws(()=>stageParts('/text',Buffer.from('test'),3),/Unknown/);
const report={bundle:cutSeed,files,assetParts,comparisons:cases,parts,negative:9,releaseReady:false};
writeFileSync('build/cuts-partitions.json',JSON.stringify(report,null,2)+'\n');
console.log(report);
