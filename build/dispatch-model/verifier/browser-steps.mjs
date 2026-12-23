// Classify steps against the distribution that the review index pins.
import assert from 'node:assert/strict';
import {parse} from 'parse5';
import {createHash} from 'node:crypto';
export function browserSteps(bundle,graph){
 const required=new Set(graph.flatMap(j=>j.steps)),map=new Map();
 function visit(node){
   const id=node.attrs?.find(a=>a.name==='id')?.value;
   if(required.has(id)){
     assert.ok(!map.has(id),'Ambiguous journey element '+id);
     const tag=node.tagName;
     assert.ok(['a','button','input','select','textarea','div','nav'].includes(tag),tag);
     map.set(id,{kind:['div','nav'].includes(tag)?'render':'control',tag});
   }
   node.childNodes?.forEach(visit);
 }
 visit(parse(bundle.assets['/index.html'].bodyText));
 for(const key of required){
   if(map.has(key))continue;
   const path='/artifacts/'+key+'.json';
   if(Object.hasOwn(bundle.assets,path)){
     map.set(key,{kind:'model',path,responseDigest:createHash('sha256').update(bundle.assets[path].bodyText).digest('hex')});
   }else if(key==='#account#acct-oidc-link-btn'){
     const element='acct-oidc-link-btn';
     assert.equal(map.get(element)?.tag,'button');
     map.set(key,{kind:'control',tag:'button',fragment:'#account',element});
   }else if(key.startsWith('#'))map.set(key,{kind:'fragment'});
   else if(key.startsWith('/'))map.set(key,{kind:'request',path:key.split('#')[0]});
   else{
     assert.match(key,/^[a-zA-Z]\w*(?:\(\w+\))?$/,'Unknown journey step '+key);
     map.set(key,{kind:'operation'});
   }
 }
 return map;
}
