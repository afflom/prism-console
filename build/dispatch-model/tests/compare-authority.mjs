// Read-only review aid. Compare the earlier 38 helper bodies and their
// enclosing declarations. Nothing in this report grants a classification.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';

const sha=value=>createHash('sha256').update(value).digest('hex');
const baseline=readFileSync('build/identity-browser.json');
assert.equal(sha(baseline),'398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449');
const original=JSON.parse(baseline);
const index=readFileSync('../../docs/evidence/clock-sites.json');
assert.equal(sha(index),'4e3be8d31c1b3b259cc12e149b40afe7616727db1d3dbf60fe3e5a2b8b09afde');
const {modules}=JSON.parse(index);
const declarations=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'}).body;
function owner(nodes,name){
 const matches=nodes.filter(n=>(n.id?.name??n.declarations?.[0]?.id?.name)===name);
 assert.equal(matches.length,1,'Missing or ambiguous declaration '+name);
 return matches[0];
}
function functions(node,text,out=[]){
 if(/^(?:FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type))
   out.push({start:node.start,sha256:sha(text.slice(node.start,node.end))});
 for(const value of Object.values(node)){
   if(value?.type)functions(value,text,out);
   if(Array.isArray(value))for(const child of value)if(child?.type)functions(child,text,out);
 }
 return out;
}
assert.ok(process.argv.length>2,'Supply at least one image file');
for(const file of process.argv.slice(2)){
 const raw=readFileSync(file),bundle=JSON.parse(raw);
 let matched=0;
 const changed=[];
 for(const {path,sites} of modules){
   const before=original.assets[path].bodyText,after=bundle.assets[path].bodyText;
   const prior=declarations(before),current=declarations(after);
   const checks=sites.slice();
   if(path==='/artifacts/edge-translator-shim.js'){
     for(const name of ['oidcJson','issuerSign','projectionBytes']){
       const [fn]=functions(owner(prior,name),before);
       checks.push({name,owner:name,sha256:fn.sha256});
     }
   }
   const expected=new Set(),actual=new Set();
   for(const key of new Set(checks.map(s=>s.owner))){
     const from=owner(prior,key),to=owner(current,key);
     const oldText=before.slice(from.start,from.end),newText=after.slice(to.start,to.end);
     if(oldText!==newText)changed.push({path,owner:key,previous:sha(oldText),current:sha(newText)});
     for(const [block,text,seen] of [[from,before,expected],[to,after,actual]]){
       const candidates=functions(block,text);
       for(const site of checks.filter(s=>s.owner===key)){
         const hits=candidates.filter(f=>f.sha256===site.sha256);
         assert.equal(hits.length,1,'Changed or ambiguous helper '+key+' / '+site.name);
         assert.ok(!seen.has(hits[0].start),'Duplicate helper '+key);
         seen.add(hits[0].start);
       }
     }
   }
   assert.equal(actual.size,expected.size);
   matched+=actual.size;
 }
 assert.equal(matched,38);
 console.log(JSON.stringify({image:sha(raw),matched,changed,scope:'comparison only'}));
}
