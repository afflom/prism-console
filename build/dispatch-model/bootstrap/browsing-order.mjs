// Move the orders of operations, the lists of fallback fields and the element
// names that the browser still wrote out into runtime.browsing. The compiler
// accepts only the reviewed rules, as before.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse,parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {marker,labelled,ordered,orderHelpers} from '../verifier/browsing.mjs';
import {changer} from './handoff-review.mjs';
import {shortLocals} from './local-names.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const fresh=['browseFlow','browseRecord','browseSource','browseMake'];
export function changeBrowsingOrder(parts){
 const code=local('src/browsing-order.js').split('\n').filter(line=>!line.startsWith('//')).join('\n').replaceAll(/\n */g,'');
 const text=shortLocals(code).text,made=new Map(parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>[n.id.name,text.slice(n.start,n.end)]));
 assert.deepEqual([...made.keys()],orderHelpers);
 for(const [name,body] of made){
  if(fresh.includes(name))continue;
  const find=(text,from=0)=>text.search(new RegExp('(?:async )?function '+name+'\\(')),at=parts.flatMap((p,i)=>typeof p==='string'&&find(p)>=0?[i]:[]);
  assert.equal(at.length,1,name);
  const whole=parts[at[0]],start=find(whole),{end}=parseExpressionAt(whole,start,{ecmaVersion:'latest',sourceType:'module'});
  assert.ok(!whole.slice(end).includes('function '+name+'('));
  // The four new functions stand before the first one that is replaced.
  parts[at[0]]=whole.slice(0,start)+(name==='savePersonalPins'?fresh.map(n=>made.get(n)).join(''):'')+body+whole.slice(end);
 }
 return parts;
}
export function orderedRules(browsing){
 const {removed,added,extended}=JSON.parse(local('models/browsing-order.json')),next=structuredClone(browsing);
 for(const name of removed){assert.ok(Object.hasOwn(next,name));delete next[name]}
 for(const [name,value] of Object.entries(added)){assert.equal(Object.hasOwn(next,name),name==='item',name);next[name]=value}
 for(const [name,rows] of Object.entries(extended))for(const [key,value] of Object.entries(rows)){assert.ok(!Object.hasOwn(next[name],key));next[name][key]=value}
 return next;
}
export function installBrowsingOrder(source,lib,host){
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x))),{runtime}=source,next=orderedRules(runtime.browsing);
 assert.ok(lib.drivers.controller.includes(marker));
 assert.equal(digest(runtime.browsing),labelled.compiled);
 if(ordered.compiled)assert.equal(digest(next),ordered.compiled);
 changeBrowsingOrder(lib.drivers.controller);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(equal[1],labelled.compiled);equal[1]=digest(next);
 });
 // The compiler that knows the new rules is built first.
 return ()=>{runtime.browsing=next};
}
