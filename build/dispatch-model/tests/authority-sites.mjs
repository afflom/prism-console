// Reconcile the two measured images with the three served authority policies.
// An exact projection is evidence of provenance, not graphical editability.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex');
const factored=process.argv.includes('--factored');
const images=factored?{
 'factored-directory':'d49cef419ad9de26dd403e7655065b448498704b1fb7c3a50cb5f251b5dd4c89',
 'served-directory':'dc66c91278a8b73747bb2e99b3f5dbe67f195b7d403fe447ed343c9619cfb1e2'
}:{
 'owner-fixed':'1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef',
 'measured-wide':'823780b8452775f748c4dd0cf7500484220cd2263b4860e4b4cc11025443c895'
};
const edge='/artifacts/edge-translator-shim.js';
const policies={PRIVATE_DIRECTORY:'directory',ISSUER:'issuer',INTEROP:'interop'};
const changes={};
function challenge(bundle,raw,name){
 const path='/artifacts/prism-runtime-library.json';
 const library=JSON.parse(bundle.assets[path].bodyText);
 const parts=library.drivers.edgeHost;
 const marker=name==='oidcJson'?'new Response':name==='DirectoryUnavailable'?'super(':'{';
 const insert=name==='oidcJson'?'null && new Response':
   name==='DirectoryUnavailable'?"throw Error('changed');super(":"{throw Error('changed');";
 const head=raw.slice(0,raw.indexOf(marker)+marker.length);
 const swap=t=>{
   assert.equal(t.split(head).length,2,name);
   return t.replace(head,()=>head.slice(0,-marker.length)+insert);
 };
 const i=parts.findIndex(x=>typeof x==='string'&&x.includes(head));
 assert.ok(i>=0,name);
 parts[i]=swap(parts[i]);
 const assets={...bundle.assets};
 assets[edge]={...assets[edge],bodyText:swap(assets[edge].bodyText)};
 assets[path]={...assets[path],bodyText:JSON.stringify(library)};
 let inventoryError=null;
 try{runtimeReview({...bundle,assets})}catch(err){inventoryError=err.message.split('\n')[0]}
 assert.equal(inventoryError,'Changed authority host '+name);
 const changed=assets[edge].bodyText;
 parse(changed,{ecmaVersion:'latest',sourceType:'module'});
 const verifyOwner=source=>assert.equal(source.split(raw).length,2,'owner bytes changed');
 verifyOwner(bundle.assets[edge].bodyText);
 assert.throws(()=>verifyOwner(changed),/owner bytes changed/);
 changes[name]={inventoryError,ownerChangeDetected:true};
}
function review(bundle){
 const text=bundle.assets[edge].bodyText;
 const {runtime}=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const {rows}=runtimeReview(bundle).callbacks.modules.find(m=>m.path===edge);
 const lines=[0];for(const m of text.matchAll(/\n/g))lines.push(m.index+1);
 const ast=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const owners=ast.body.map(n=>n.declaration??n).filter(n=>['FunctionDeclaration','ClassDeclaration','VariableDeclaration'].includes(n.type));
 return Object.entries(policies).map(([entry,key])=>{
   const {callbacks,classification}=rows.find(row=>row.entry===entry&&row.classification.category==='model-target');
   assert.equal(classification.category,'model-target');
   const policy=JSON.stringify(runtime[key]);
   const marker='const '+entry+'=';
   const verify=source=>assert.equal(source.split(marker+policy).length,2,'Wrong projection '+key);
   verify(text);
   assert.throws(()=>verify(text.replace(marker+policy,marker+'{}')),/Wrong projection/);
   const functions=new Map();
   for(const site of callbacks){
     const start=lines[site.line-1]+site.column;
     const body=Buffer.from(text.slice(start)).subarray(0,site.bytes).toString();
     assert.equal(sha(body),site.sha256);
     const inside=owners.filter(n=>n.start<=start&&start+body.length<=n.end);
     assert.equal(inside.length,1,entry+': '+site.name);
     const [owner]=inside;
     const names=new Set(),literals=new Set(),numbers=new Set(),patterns=new Set(),operators=new Set();
     function visit(x){
       if(!x||typeof x!=='object')return;
       if(x.type==='Literal'&&typeof x.value==='number')numbers.add(x.value);
       if(x.type==='Literal'&&x.regex)patterns.add(x.raw);
       if(x.operator)operators.add(x.operator);
       if(x.type==='Identifier')names.add(x.name);
       if(x.type==='Literal'&&typeof x.value==='string'&&x.value)literals.add(x.value);
       for(const v of Object.values(x))visit(v);
     }
     if(!functions.has(owner)){
       visit(owner);
       const raw=text.slice(owner.start,owner.end);
       const name=owner.id?.name??owner.declarations[0].id.name;
       if(!groups)challenge(bundle,raw,name);
       functions.set(owner,{name,sha256:sha(raw),bytes:Buffer.byteLength(raw),
         numbers:[...numbers],patterns:[...patterns],operators:[...operators],
         references:Object.keys(policies).filter(k=>names.has(k)),
         literals:[...literals].map(x=>x.length<=100?x:{bytes:Buffer.byteLength(x),sha256:sha(x)}),sites:[]});
     }
     functions.get(owner).sites.push({name:site.name,offset:start-owner.start,sha256:site.sha256,reviewed:site.reviewed??false});
   }
   return {entry,model:'runtime.'+key,fields:Object.keys(runtime[key]),policySha256:sha(policy),callbacks:callbacks.length,functions:[...functions.values()]};
 });
}
let groups;
for(const [name,digest] of Object.entries(images)){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),digest);
 const result=review(JSON.parse(raw));
 if(groups)assert.deepEqual(result,groups);
 else groups=result;
}
const report={type:'prism.authority-sites.v1',approved:false,images,groups,changes};
const evidence='../../docs/evidence/'+(factored?'authority-factored':'authority-sites')+'.json';
if(process.argv.includes('--update'))writeFileSync(evidence,JSON.stringify(report,null,1)+'\n');
else assert.deepEqual(JSON.parse(readFileSync(evidence)),report);
for(const {entry,callbacks,functions} of groups)console.log(entry,callbacks,functions.map(f=>f.name).join(','));
