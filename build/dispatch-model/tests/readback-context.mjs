import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {readbackContextImage,readbackPart} from '../verifier/journey-readback.mjs';
import {decisionImage} from '../verifier/proposal-decisions.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';

const page='/manager-app.js',edge='/artifacts/edge-translator-shim.js';
function load(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
 const bundle=JSON.parse(bytes),text=bundle.assets[page].bodyText;
 const nodes=parse(text,{sourceType:'module',ecmaVersion:'latest'}).body.filter(n=>n.id?.name==='readbackIs');
 assert.equal(nodes.length,1);
 const [node]=nodes;
 const source=JSON.parse(bundle.assets[sourcePath].bodyText);
 const evaluate=Function('config','readback','privateIdentity','readbackRule','return '+text.slice(node.start,node.end));
 return {bundle,source,evaluate,model:source.runtime.journeyReadback};
}
const parent=load('proposal-decisions',decisionImage),child=load('readback-context',readbackContextImage);
assert.deepEqual(child.bundle.assets[edge],parent.bundle.assets[edge]);
const copy=structuredClone(child.model);
delete copy.context;
assert.deepEqual(copy,parent.model);
const {drivers}=JSON.parse(child.bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
readbackPart(child.source,drivers);
const edits=[c=>delete c.active,c=>c.active='configuration',c=>c.config='constructor',c=>c.terms='privateIdentity'];
if(process.argv[2]==='--compiler'){
 const {bundle}=child,host=await loadHost(bundle.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 for(const edit of edits){
  const source=structuredClone(child.source);
  edit(source.runtime.journeyReadback.context);
  assert.throws(()=>readbackPart(source,drivers),/Unreviewed readback rules/);
  const inputs=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(source))});
  for(const portable of [false,true]){
   const reply=await (await boot(host,wasmBytes,inputs,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(reply.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
  }
  console.log('Both engines rejected',edit.toString());
 }
 process.exit(0);
}
const config={configured:true},input={config:false,active:'caller',terms:null,id:1};
function exercise({evaluate,model},name,identity,stop){
 const calls=[];
 let reads=0;
 const is=evaluate(config,model,()=>{reads++;return identity},(facts,rule)=>{
  assert.equal(facts.config,config);
  assert.equal(facts.terms,model.terms);
  assert.equal(facts.active,identity);
  assert.equal(facts.id,1);
  const negate=model.rules[name][calls.length].startsWith('!');
  calls.push(rule);
  return (calls.length!==stop)!==negate;
 });
 assert.equal(is(name,input),stop===0);
 assert.equal(reads,1);
 assert.deepEqual(calls,model.rules[name].slice(0,stop||undefined).map(x=>x.replace(/^!/,'')));
 return calls;
}
let count=0;
for(const [name,rules] of Object.entries(parent.model.rules)){
 for(const identity of [null,'holder','switched']){
  for(let stop=0;stop<=rules.length;stop++){
   assert.deepEqual(exercise(child,name,identity,stop),exercise(parent,name,identity,stop));
   count++;
  }
 }
}
assert.deepEqual(input,{config:false,active:'caller',terms:null,id:1});
for(const [key,port] of Object.entries(child.model.context)){
 const model=structuredClone(child.model);
 delete model.context[key];
 model.context.renamed=port;
 const is=child.evaluate(config,model,()=>42,(facts)=>{
  assert.equal(facts.renamed,{active:42,config,terms:model.terms}[key]);
  assert.equal(Object.hasOwn(facts,key),false);
  return true;
 });
 assert.equal(is('signed',{}),true);
 model.context.renamed='constructor';
 assert.throws(()=>is('signed',{}),/Unknown readback binding/);
}
console.log(count,'comparisons over',Object.keys(parent.model.rules).length,'rules and three remapped bindings');
