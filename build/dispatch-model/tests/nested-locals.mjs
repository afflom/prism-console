// Check the name-shortening pass without using its own scope code. Every use of
// a name must reach the same declaration in both modules, and every name that
// comes from outside a function must keep its spelling.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {shortLocals} from '../bootstrap/local-names.mjs';
import {uses} from '../verifier/name-uses.mjs';
import {reviewedOwners} from '../verifier/reviewed-owners.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const same=(a,b)=>JSON.stringify(uses(a))===JSON.stringify(uses(b));

// 1. Small programs that a careless rename would break. Run both spellings.
const cases=[
 ['a local next to an outer name of the same spelling',"const total=5;function main(count){{const total=count*2;if(total>100)return total}return total+count}",[1,60]],
 ['a free name that looks like a new one',"const a=3,b=4;function main(value){const other=value+a;return [other].map(item=>item+b+a)}",[1]],
 ['shorthand in and out',"function main(value){const {first,second:renamed=2,...others}=value,build=({value})=>({value,first});return JSON.stringify([build(others),renamed,first])}",[{first:1,value:2,x:3}]],
 ['a default in shorthand',"function main({name='x',rest=name}={}){return name+rest+name}",[undefined,{name:'q'}]],
 ['closures in a loop',"function main(size){const makers=[];for(let index=0;index<size;index++)makers.push(()=>index);return makers.map(make=>make()).join()}",[3]],
 ['a nested name reused in two scopes',"function main(list){const result=list.map(entry=>{const list=[entry];return list.concat(entry)});return JSON.stringify([result,list])}",[[1,2]]],
 ['catch, switch and labels',"function main(value){outer:for(const value2 of [1,2,3]){switch(value2){case 2:{const caught=value2;try{throw caught}catch(caught){return caught+value}}default:continue outer}}}",[5]],
 ['a recursive function expression',"function main(value){return (function walk(count){return count?count+walk(count-1):0})(value)}",[4]],
 ['var and arguments',"function main(value){var hoisted=value;{var hoisted=hoisted+1}return (function(){return arguments.length+hoisted})(1,2)}",[4]],
 ['a method and a key with a local spelling',"function main(value){const holder={value(){return value},other:value,['value'+value]:1};return JSON.stringify([holder.value(),holder])}",[7]],
 ['names of an object read later',"function main(value){const facts={value,double:value*2};return Object.keys(facts).join()+facts.value}",[7]],
 ['a class',"function main(value){class Holder{#kept=value;static made=1;read(value=this.#kept){return value+Holder.made}}return new Holder().read()}",[7]]
];
for(const [name,text,inputs] of cases){
 const {text:short}=shortLocals(text),main=code=>new Function(code+';return main')();
 assert.ok(same(text,short),name);
 for(const input of inputs)assert.deepEqual(main(short)(structuredClone(input)),main(text)(structuredClone(input)),name);
}
// The independent check notices a capture and a renamed outer name.
assert.ok(!same("function f(x){return y=>x+y}","function f(x){return x=>x+x}"));
assert.ok(!same("function f(x){return x+el}","function f(x){return x+a}"));
assert.ok(!same("function f(x){return {x}}","function f(a){return {a}}"));

// 2. The whole console and translator.
const report={type:'prism.nested-locals.v1',programs:cases.length,images:[]};
for(const name of process.argv.slice(2).filter(x=>!x.startsWith('--'))){
 const [raw,shortRaw]=['','-short'].map(end=>fs.readFileSync('build/'+name+end+'.json')),[before,after]=[raw,shortRaw].map(x=>JSON.parse(x)),row={before:sha(raw),after:sha(shortRaw),saved:raw.length-shortRaw.length,modules:{}};
 const kept=reviewedOwners(before);
 for(const [path,a] of Object.entries(before.assets)){
  const b=after.assets[path];
  if(!['/manager-app.js','/artifacts/edge-translator-shim.js'].includes(path)){
   if(!['/artifacts/prism-runtime-library.json','/artifacts/prism-workspace-source.json'].includes(path)&&JSON.stringify(a)!==JSON.stringify(b))(row.otherChanges??=[]).push(path);
   continue;
  }
  const [x,y]=[uses(a.bodyText),uses(b.bodyText)];assert.equal(x.length,y.length);x.forEach((v,i)=>assert.equal(y[i],v,path+' use '+i));
  const bodies=text=>new Map(parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>n.type==='FunctionDeclaration').map(n=>[n.id.name,text.slice(n.start,n.end)]));
  const [p,q]=[bodies(a.bodyText),bodies(b.bodyText)];let exact=0;
  for(const [id,body] of p)if(kept.includes(id)){assert.ok(q.get(id)===body,'Changed reviewed function '+id);exact++}
  row.modules[path]={uses:x.length,functions:p.size,reviewedUnchanged:exact,shorter:a.bodyText.length-b.bodyText.length};
 }
 // The model itself is unchanged. Only its pointer to the library moves.
 const models=[before,after].map(b=>JSON.parse(b.assets['/artifacts/prism-workspace-source.json'].bodyText));
 assert.notEqual(models[0].library,models[1].library);models[1].library=models[0].library;assert.deepEqual(models[1],models[0]);
 assert.ok(before.wasmBase64===after.wasmBase64);report.images.push(row);
}
if(process.argv.includes('--update'))fs.writeFileSync('../../docs/evidence/nested-locals.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,1));
