// Size pass. A chain of branches may look the same value up again for each
// test. Read it once before the chain and use that local in the rest of it.
// Only a lookup that the chain always makes first is moved, so nothing is read
// that was not read before, and nothing is read earlier.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),hash=x=>createHash('sha256').update(x).digest('hex');
const only=node=>{const keys=Object.keys(node);return keys.length===1?keys[0]:null};
const base=name=>String(name).split('.')[0];
// These read nothing but their arguments, and always all of them.
const plain=new Set(['$get','$item','$type','$length']);
const whole=new Set([...plain,'$equal','$not','$present','$atLeast','$greater','$contains']);
// The first images only used branches. The wide pass also takes a list of
// tests and a comparison, which evaluate their parts in order too.
export const narrow=['$branch'],wide=['$branch','$all','$any','$equal'];
const letters='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

// The names that a lookup reads, or null when it is anything else.
function names(node){
 if(Array.isArray(node)){const all=node.map(names);return all.includes(null)?null:all.flat()}
 if(!node||typeof node!=='object')return [];
 const op=only(node);
 if(op==='$data')return [];
 if(op==='$input')return [base(node.$input)];
 return plain.has(op)?names(node[op]):null;
}
// Lookups that run whenever this node runs, before any choice is made.
function first(node,out=[]){
 if(Array.isArray(node)){node.forEach(x=>first(x,out));return out}
 if(!node||typeof node!=='object')return out;
 const op=only(node),arg=node[op];
 if(plain.has(op)&&names(node))out.push(node);
 if(whole.has(op))first(arg,out);
 else if(['$all','$any','$branch'].includes(op)&&Array.isArray(arg))first(arg[0],out);
 return out;
}
// Every place below the node where the same text means the same value.
function places(node,text,free){
 const out=[],bound=name=>free.has(base(name));
 (function walk(x){
  if(!x||typeof x!=='object')return;
  if(!Array.isArray(x)&&only(x)==='$data')return;
  for(const key of Object.keys(x)){
   const child=x[key];
   if(child&&typeof child==='object'&&JSON.stringify(child)===text){out.push([x,key]);continue}
   if(key==='$let'&&Array.isArray(child)){
    for(const row of child.slice(0,-1)){
     if(!Array.isArray(row)||row.length!==2)return;
     if(JSON.stringify(row[1])===text)out.push([row,1]);else walk(row[1]);
     if(bound(row[0]))return;
    }
    const last=child.length-1;
    if(JSON.stringify(child[last])===text)out.push([child,last]);else walk(child[last]);
   }else if(child&&typeof child==='object'&&typeof child.as==='string'&&Object.hasOwn(child,'from')){
    if(JSON.stringify(child.from)===text)out.push([child,'from']);else walk(child.from);
    if(bound(child.as))continue;
    for(const part of Object.keys(child))if(part!=='from'){
     if(JSON.stringify(child[part])===text)out.push([child,part]);else walk(child[part]);
    }
   }else walk(child);
  }
 })(node);
 return out;
}
const cost=x=>JSON.stringify(JSON.stringify(x)).length-2;
export function shareLookups(service,chains=narrow,least=60){
 const used=new Set();
 (function all(x){if(typeof x==='string')for(const part of x.split('.'))used.add(part);else if(x&&typeof x==='object')for(const [k,v] of Object.entries(x)){used.add(k);all(v)}})(service);
 const shared=[];
 (function walk(holder,key){
  const node=holder[key];
  if(!node||typeof node!=='object')return;
  if(!Array.isArray(node)&&only(node)==='$data')return;
  if(!Array.isArray(node)&&chains.includes(only(node))&&Array.isArray(node[only(node)])){
   let best=null;
   for(const lookup of first(node)){
    const text=JSON.stringify(lookup),spots=places(node,text,new Set(names(lookup)));
    const saved=(spots.length-1)*cost(lookup)-spots.length*cost({$input:'a'})-cost({$let:[['a'],0]});
    if(spots.length>1&&saved>=least&&saved>(best?.saved??0))best={lookup,spots,saved};
   }
   const name=best&&[...letters].find(x=>!used.has(x));
   if(name){
    used.add(name);
    for(const [parent,at] of best.spots)parent[at]={$input:name};
    holder[key]={$let:[[name,best.lookup],node]};
    shared.push([name,best.spots.length,best.saved]);
    walk(holder[key].$let,1);return;
   }
  }
  for(const k of Object.keys(node))walk(node,k);
 })(service,'output');
 return shared;
}
// Undo the pass: put each lookup back where its local is read.
export function restoreLookups(service,shared){
 const added=new Set(shared.map(([name])=>name));
 return (function back(x,values){
  if(Array.isArray(x))return x.map(y=>back(y,values));
  if(!x||typeof x!=='object')return x;
  const op=only(x);
  if(op==='$input'&&values.has(x.$input))return values.get(x.$input);
  if(op==='$let'&&Array.isArray(x.$let)&&x.$let.length===2&&added.has(x.$let[0][0])){
   const next=new Map(values);next.set(x.$let[0][0],back(x.$let[0][1],values));return back(x.$let[1],next);
  }
  return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,back(v,values)]));
 })(service,new Map());
}
// A rebuild does not read every lookup of these, so it cannot prove them.
const unread=['compiler.handoff','compiler.spanLimits','compiler.part','compiler.configure','compiler.inspect','compiler.installProjection',
 'compiler.describeControl','compiler.composeReceipt','compiler.handoffPolicy','compiler.history','compiler.replay','compiler.scalarTarget'];
// These are compared as a whole by a review or a test.
const compared=['admission.stage','compiler.intrinsicBindings','compiler.commandModule','compiler.componentInterfaces',
 'compiler.interactions','agent.workspace','agent.permit','standards.report','standards.audit','stage.document',
 'compiler.planGate','compiler.planDocument','agent.testRevision','agent.testPermit','agent.namedRunPermit',
 'compiler.editDecision','compiler.edgeHost','compiler.controller','compiler.driverModule','compiler.assetDocuments','compiler.editOne','compiler.witnessAssignment'];
export function installSharedLookups(source,lib,host,chains=narrow,skip=[...compared,...unread]){
 const changed={};
 for(const fn of lib.kernel.functions){
  if(fn.derive!=='projection'||!fn.service.startsWith('compiler.')||fn.layouts?.length!==1||skip.includes(fn.service))continue;
  const service=source.runtime.services[fn.service];if(!service)continue;
  const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
  if(fn.layouts[0]!==layout())continue;
  const before=structuredClone(service),shared=shareLookups(service,chains);
  if(!shared.length)continue;
  assert.deepEqual(restoreLookups(service,shared),before,fn.service);
  changed[fn.service]=shared;fn.layouts=[layout()];
 }
 return changed;
}
const option=name=>{const at=process.argv.indexOf(name);return at<0?null:process.argv[at+1]};
if(import.meta.main){
 const raw=readFileSync(option('--bundle')),base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
 const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 const changed=installSharedLookups(source,lib,host,process.argv.includes('--wide')?wide:narrow);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});assets.set(library,{body:pack(lib)});
 const build=async kernel=>{
  const r=await (await boot(host,kernel,assets))({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,300));assert.equal(r.structuredContent.releaseReady,false);return r.structuredContent.bundle;
 };
 // The old compiler emits the new kernel. That kernel must then emit itself.
 const first=await build(wasmBytes),bundle=await build(Buffer.from(first.wasmBase64,'base64'));
 assert.ok(first.wasmBase64===bundle.wasmBase64);
 const child=pack(bundle);assert.ok(child.length<raw.length);
 writeFileSync(option('--out'),child);writeFileSync(option('--out').replace(/\.json$/,'-map.json'),pack(changed));
 console.log(hash(child),child.length,child.length-raw.length,Object.keys(changed).length,'services');
}
