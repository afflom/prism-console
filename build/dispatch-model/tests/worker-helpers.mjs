// Extract the eight reviewed closures from their original lexical owners.
// Supply independent values for the free variables and check observable results.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {edgeCallbackInventory,edgeModule} from '../verifier/edge-decisions.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const name=process.argv[2]??'combined-paths';
const raw=readFileSync('build/'+name+'.json');
assert.equal(sha(raw),({
 'combined-live':'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be',
 'combined-paths':'352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8',
 'browsing-paths':'a31e6353237ac27ccd84557dc5b9f09c432d57f215bb8ca8fd305901b01459e7'
})[name]);
const image=JSON.parse(raw),text=image.assets[edgeModule].bodyText;
const {body}=parse(text,{ecmaVersion:'latest',sourceType:'module'});
const row=edgeCallbackInventory(image).rows.find(r=>r.entry==='serveGraphPreview');
assert.equal(row.callbacks.length,20);
assert.deepEqual(row.callbacks.filter(c=>!c.reviewed).map(c=>c.name),
 ['serveGraphPreview','executeMachine','runSavedMachine','compareIsolated','inspect','execute','(anonymous)','runWorkspaceFlow','validKey']);
function closure(index,owner,env){
 const c=row.callbacks[index];
 assert.equal(c.reviewed.owner,owner);
 const root=body.find(s=>s.id?.name===owner);
 const matches=[];
 function visit(n){
   if(!n||typeof n!=='object')return;
   if(n.type?.includes('Function')){
     const code=text.slice(n.start,n.end);
     if(sha(code)===c.sha256)matches.push(code);
   }
   Object.values(n).forEach(visit);
 }
 visit(root);
 assert.equal(matches.length,1);
 return Function(...Object.keys(env),'"use strict";return ('+matches[0]+');')(...Object.values(env));
}
const headers={'x-example':'sample'};
const reject=closure(1,'serveGraphPreview',{headers});
for(const code of [400,403,404,405,409,418,503]){
 const r=reject(code);
 assert.equal(r.status,code);
 assert.deepEqual(Object.fromEntries(r.headers),headers);
 assert.equal(r.body,null);
}
for(const details of ['$&',"$'","$\x60",'$1','<kbd>ç</kbd>']){
 const insert=closure(3,'serveGraphPreview',{details});
 assert.equal('<body>end'.replace('<body>',insert),'<body>'+details+'end');
}
const deny=closure(5,'executeMachine',{});
const isolated=new Proxy(Object.create(null),{get:closure(6,'executeMachine',{deny})});
for(const key of ['unknown','constructor','fetch',Symbol('x')]){
 assert.equal(isolated[key],deny);
 assert.throws(()=>isolated[key](),/Transition requested host access/);
}
const TE=new TextEncoder(),hash=bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex');
const path='/sample',textValue=JSON.stringify({a:['ü',null,31]});
const bundle={assets:{[path]:{bodyText:textValue}}},a={outputs:{[path]:hash(TE.encode(textValue))}};
const read=closure(9,'runSavedMachine',{TE,hash,bundle,a});
assert.deepEqual(read(path),JSON.parse(textValue));
bundle.assets[path].bodyText+=' ';
assert.throws(()=>read(path),/Unverified model/);
bundle.assets[path].bodyText='{';
a.outputs[path]=hash(TE.encode('{'));
assert.throws(()=>read(path),SyntaxError);
const e={},imports={},sentinel={};
const bind=closure(10,'runSavedMachine',{e,instantiateKernel:(module,arg)=>{
 assert.equal(module,e);assert.equal(arg,imports);return sentinel;
}});
assert.equal(bind(imports),sentinel);
for(const id of [0,'other-id',null]){
 const answer=closure(17,'runWorkspaceFlow',{rpc:{id}});
 const fail=closure(18,'runWorkspaceFlow',{answer});
 for(const [value,error] of [[{result:['other',42]},false],[{code:'SAMPLE'},true]]){
   const r=error?fail(value.code):answer(value);
   assert.equal(r.headers.get('cache-control'),'private, no-store');
   assert.match(r.headers.get('content-type'),/^application\/json/);
   assert.deepEqual(await r.json(),{jsonrpc:'2.0',id,result:{structuredContent:value,
     content:[{type:'text',text:JSON.stringify(value)}],...error?{isError:true}:{}}});
 }
}
console.log(name,'eight worker closures checked, nine application callbacks remain in this group');
