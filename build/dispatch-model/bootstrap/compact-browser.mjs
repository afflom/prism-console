// Rename simple function-local bindings only in the installed controller
// literals. Neither object field names nor identifiers outside a body change.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
const parseModule=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'});
const sha=x=>createHash('sha256').update(x).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const visit=(node,fn,parent)=>{
 if(!node?.type)return;
 fn(node,parent);
 for(const value of Object.values(node)){
   if(Array.isArray(value))for(const child of value)visit(child,fn,node);
   else if(value?.type)visit(value,fn,node);
 }
};
const functions=['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'];
function locals(fn){
 const uses=new Map(),declared=new Set(),excluded=new Set();
 const exclude=pattern=>visit(pattern,n=>{if(n.type==='Identifier')excluded.add(n.name)});
 const add=id=>{
   if(id.type!=='Identifier'||declared.has(id.name))exclude(id);
   else declared.add(id.name);
 };
 for(const param of fn.params)if(param.type==='Identifier')add(param);else exclude(param);
 for(const node of fn.body.body)if(node.type==='VariableDeclaration'&&node.kind!=='var'){
   for(const d of node.declarations){
     if(d.init&&['FunctionExpression','ArrowFunctionExpression','ClassExpression'].includes(d.init.type))exclude(d.id);
     else add(d.id);
   }
 }
 let dynamic=false;
 visit(fn,(n,p)=>{
   if(functions.includes(n.type)){
     if(n.id)exclude(n.id);
     if(n!==fn)n.params.forEach(exclude);
   }
   if(n.type==='CatchClause')exclude(n.param);
   if(n.type==='ClassExpression'||n.type==='ClassDeclaration')exclude(n.id);
   if(n.type==='VariableDeclaration'&&(!fn.body.body.includes(n)||n.kind==='var'))for(const d of n.declarations)exclude(d.id);
   if(n.type==='Property'&&n.shorthand)exclude(n.key);
   if(n.type==='Identifier'){
     if(n.name==='eval')dynamic=true;
     if(!p.computed&&(p.key===n||p.type==='MemberExpression'&&p.property===n))return;
     if(p.label===n)return;
     if(!uses.has(n.name))uses.set(n.name,[]);
     uses.get(n.name).push(n);
   }
 });
 if(dynamic)return [];
 return [...uses].filter(([name,nodes])=>declared.has(name)&&!excluded.has(name)&&name.length>=4&&nodes.length>=2);
}
function substitute(text,entries){
 let out='',at=0;
 for(const {start,end,from,to} of entries.sort((a,b)=>a.start-b.start)){
   assert.ok(start>=at);
   assert.equal(text.slice(start,end),from);
   out+=text.slice(at,start)+to;
   at=end;
 }
 return out+text.slice(at);
}
export function compactBrowser(text,controller,keep=[],slots=[2,4,6]){
 const tree=parseModule(text),reverse=Object.create(null),edits=[];
 for(const i of slots){
   const block=controller[i],offset=text.indexOf(block);
   assert.ok(offset>=0&&text.lastIndexOf(block)===offset);
   const changes=[];
   for(const fn of tree.body){
     if(fn.type!=='FunctionDeclaration'||fn.start<offset||fn.end>offset+block.length)continue;
     const owner=fn.id.name;
     if(keep.includes(owner)||['recordAccountAction','observeAccount','requireMatch','releaseReview','observeHandoff','observeJourney'].includes(owner))continue;
     const names=new Set();
     visit(fn,n=>{if(n.type==='Identifier')names.add(n.name)});
     const letters='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
     let serial=0;
     for(const [from,nodes] of locals(fn).sort((a,b)=>b[1].length-a[1].length)){
       let to;
       do{to=letters[serial]??'z'+serial.toString(36);serial++}while(names.has(to));
       if(to.length>=from.length)continue;
       (reverse[owner]??={})[to]=from;
       for(const {start,end} of nodes){
         edits.push({start,end,from,to});
         changes.push({start:start-offset,end:end-offset,from,to});
       }
     }
   }
   controller[i]=substitute(block,changes);
 }
 const compact=substitute(text,edits),restore=[];
 for(const fn of parseModule(compact).body){
   if(fn.type!=='FunctionDeclaration'||!Object.hasOwn(reverse,fn.id.name))continue;
   const table=reverse[fn.id.name];
   visit(fn,n=>{
     if(n.type==='Identifier'&&Object.hasOwn(table,n.name))
       restore.push({start:n.start,end:n.end,from:n.name,to:table[n.name]});
   });
 }
 assert.ok(substitute(compact,restore)===text,'Incomplete controller reversal');
 return {reverse,compact};
}
if(import.meta.main){
 const raw=readFileSync('build/compact-scopes.json');
 assert.equal(sha(raw),'c9ed0ba425b46b4f7fd871ef1738aa81265a02734b2aae99d54c8de0c74e94cc');
 const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json',app='/manager-app.js';
 const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 const {compact,reverse}=compactBrowser(base.assets[app].bodyText,lib.drivers.controller);
 console.log('Functions',Object.keys(reverse).length,'saved per controller',base.assets[app].bodyText.length-compact.length);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const run=await boot(host,wasmBytes,assets);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 const {bundle}=r.structuredContent;
 assert.ok(bundle.wasmBase64===base.wasmBase64);
 assert.ok(bundle.assets[app].bodyText===compact);
 console.log(sha(pack(bundle)),measureEvidenceCapacity(bundle));
 writeFileSync('build/compact-browser.json',pack(bundle));
 writeFileSync('build/compact-browser-map.json',pack(reverse));
}
