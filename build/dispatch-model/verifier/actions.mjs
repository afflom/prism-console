import {evaluatorPins,corePins,binaryLinks} from './core.mjs';
import {writerPin,componentPin} from './assembly-rules.mjs';
import {linkedPins} from './linked.mjs';
// Resolve each public operation and service against the actual code section.
// A match here identifies bytes and their inputs. It does not transfer a verdict.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {origins} from './origins.mjs';
import {blake3} from '@noble/hashes/blake3';
const sha=b=>createHash('sha256').update(b).digest('hex');
const key=v=>'blake3:'+Buffer.from(blake3(Buffer.from(canonical(v)))).toString('hex');
const layouts=new Map();
function declare(keys,...counts){
 for(const tag of keys.split(' ')){assert.ok(!layouts.has(tag));layouts.set(tag,counts);}
}
declare('output preserveInputs unit preserveArguments clearScratch stepName json_new_arr repeat lookupTerm lastParameter variantFields subjectBatch',0);
declare('json_to_i32 resumeValue loadState outputProperty discard parameter allocate literal result read outputItem bindingText empty json_type val_len bindOutputs outputSpan forStep bindingConstant json_clone json_from_i32 json_keys wide unsignedCounter word portNumber forWritable forDiagnostic boundSpan octet repeatIf population forExcluded',1);
declare('saveState json_get capture json_push json_del bind distinct after outputPath val_eq atEnd json_at sum bindField atOrPast writeWord atLeastWide loadWide wordAt equal forPort writeByte before matchBinding mem_to_str formatCall shiftLeft union str_contains intersection shiftRight',2);
declare('json_set alias chooseValue bindName storeAt storeByte storeWide ifArgument str_to_mem',3);
declare('ifPortValue',4);
declare('guard ifBound',2,3);
declare('outputFields outputRules',0,1);
declare('forOutput leaveIf',1,2);
declare('sequence scope cycle',...Array.from({length:64},(_,i)=>i+1));
const firstName=new Set('saveState resumeValue loadState outputProperty outputFields allocate capture literal read bindingText bind bindOutputs outputSpan ifBound bindingConstant bindField ifArgument outputRules forPort portNumber ifPortValue boundSpan matchBinding'.split(' '));
const positions=new Set('parameter outputItem storeAt storeByte storeWide loadWide wordAt'.split(' '));
const adapters=['form','encoding','archive','traversal','formFields','wordRules'];
const marker='compiler.intrinsicCatalog';
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=v=>Number.isInteger(v)&&(v|0)===v;
export function resolveActions(kernel,services){
 const rule=services[marker],catalog=rule.actions;
 const {actions,state}=catalog;
 const ports=new Map();
 for(const [i,f] of kernel.functions.entries())if(f.derive==='projection'){
   assert.ok(!ports.has(f.service));ports.set(f.service,{i,f});
 }
 assert.deepEqual([...ports.keys()].sort(),Object.keys(services).sort());
 assert.deepEqual(Object.keys(actions).sort(),[...new Set(Object.values(services).map(r=>r.action))].sort());
 const occupied=new Map();
 for(const [name,[address,width]]of Object.entries(state)){
   assert.ok(int(address)&&[1,2,4].includes(width)&&address%width===0&&address>=0&&address+width<=kernel.pages*65536,name);
   for(let b=address;b<address+width;b++){
     if(occupied.has(b))assert.deepEqual([occupied.get(b),name].sort(),[b===691324?'boot':'operation','phase'].sort());
     occupied.set(b,name);
   }
 }
 const seen=new Set(),users={},targets={},selectors=new Map();
 let nodes=0;
 function validate(node,depth=0){
   assert.ok(++nodes<65536&&depth<96);
   if(int(node))return;
   assert.ok(Array.isArray(node),'invalid action operand '+String(node).slice(0,30));
   const [raw,...args]=node;
   if(['str_slice','json_stringify','negative','str_concat'].includes(raw)){
     assert.equal(ports.get(marker).f.layouts[0],evaluatorPins.catalog);
     assert.equal(args.length,raw==='str_slice'?3:2);args.forEach(x=>validate(x,depth+1));return;
   }
   if(raw==='scratch'||raw==='json_new_obj'||raw==='mem_to_bytes'||raw==='link.digestHex'||(typeof raw==='string'&&raw.startsWith('link.')&&Object.hasOwn(binaryLinks,raw.slice(5)))){
     assert.ok([corePins.catalog,evaluatorPins.catalog].includes(ports.get(marker).f.layouts[0]));
     const arity={scratch:1,json_new_obj:0,mem_to_bytes:2,'link.digestHex':3}[raw]??
       kernel.types[kernel.functions[binaryLinks[raw.slice(5)]-kernel.imports.length].type][0].length;
     assert.equal(args.length,arity);
     if(raw==='scratch')assert.ok([32000,32016,32040].includes(args[0]));
     args.forEach(x=>validate(x,depth+1));return;
   }
   if(['difference','within','byteAt'].includes(raw)){
     assert.ok([writerPin,componentPin,corePins.catalog,evaluatorPins.catalog].includes(ports.get(marker).f.layouts[0]));
     assert.equal(args.length,2);
     if(raw==='byteAt')assert.ok(int(args[0])&&args[0]>=0);
     args.forEach(x=>validate(x,depth+1));return;
   }
   const linked=raw==='link.unsignedCounter'||raw==='link.lookupTerm';
   if(linked)assert.ok([linkedPins.catalog,linkedPins.diagnosticCatalog,linkedPins.valuesCatalog,writerPin,componentPin,corePins.catalog,evaluatorPins.catalog].includes(ports.get(marker).f.layouts[0]));
   if(raw==='markers'){
     assert.ok([linkedPins.diagnosticCatalog,linkedPins.valuesCatalog,writerPin,componentPin,corePins.catalog,evaluatorPins.catalog].includes(ports.get(marker).f.layouts[0]));
     assert.equal(args.length,1);validate(args[0],depth+1);return;
   }
   const tag=linked?raw.slice(5):raw;
   if(tag==='actionCall'){
     const [target,...inputs]=args;
     assert.ok(ports.has(target),'unknown action target '+target);
     const f=ports.get(target).f,abi=kernel.types[f.type];
     // The privacy diagnostic passes a pointer and length through one span.
     let slots=0;
     for(const a of inputs){validate(a,depth+1);slots+=a[0]==='outputSpan'?2:1;}
     assert.equal(slots,abi[0].length,'target arity '+target);
     targets[target]=slots;
     return;
   }
   assert.ok(layouts.get(tag)?.includes(args.length),'unknown action instruction or arity '+tag);
   if(['saveState','loadState'].includes(tag)){
     assert.ok(Object.hasOwn(state,args[0]),'unbound state cell');
     if(tag==='loadState')assert.equal(state[args[0]][1],4);
     seen.add(args[0]);
   }
   for(const [i,x] of args.entries()){
     if(tag==='matchBinding'&&i===1){
       assert.ok(record(x));assert.deepEqual(Object.keys(x).sort(),['s','v','z']);
       for(const option of Object.values(x))validate(option,depth+1);
     }else if(['alias','bindName','bindField','outputPath'].includes(tag)||(i===0&&(firstName.has(tag)||tag==='forOutput'&&args.length===2))){
       assert.equal(typeof x,'string','missing name for '+tag);
       assert.ok(x.length||tag==='alias'&&i===1);
     }else if(i===0&&positions.has(tag)||i===1&&tag==='leaveIf')assert.ok(int(x)&&x>=0,'invalid offset or index');
     else validate(x,depth+1);
   }
 }
 for(const [action,spec]of Object.entries(actions)){
   users[action]=[];
   for(const [name,row]of Object.entries(spec.variants??{'*':spec})){
     if(name!=='*')assert.equal(services[name]?.action,action);
     validate(row.body);
   }
   for(const [name,adapter]of Object.entries(spec.specialized??{})){
      assert.equal(services[name]?.action,action);
      assert.ok(adapters.includes(adapter.adapter));
   }
 }
 assert.deepEqual([...seen].sort(),Object.keys(state).sort());
 for(const [name,{i,f}]of ports){
   const rule=services[name],spec=actions[f.action];
   assert.equal(f.action,rule.action);
   const selected=spec.specialized?.[name]??spec.variants?.[name]??spec;
   const adapter=adapters.find(k=>f[k]!==undefined)??(name==='syntax.executable'?'wordRules':undefined);
   assert.equal(selected.adapter,adapter,'adapter for '+name);
   if(adapter&&adapter!=='wordRules')assert.equal(f[adapter],selected.value,name);
   if(!adapter)assert.ok(selected.body,'missing variant '+name);
   if(selected.kinds)assert.equal(f.kinds,selected.kinds);
   if(selected.service)assert.equal(name,selected.service);
   if(selected.sealed)assert.ok(f.layouts?.length);
   for(const k of ['mode','phase'])if(selected[k]!==undefined)assert.equal(f.resume?.[k],selected[k]);
   users[f.action].push(name);
   selectors.set(i,{name,action:f.action,adapter:adapter??null,operation:key(selected),definition:key(rule),port:key(f)});
 }
 const seal=key(rule).slice(7);
 assert.deepEqual(ports.get(marker).f.layouts,[seal],'unreviewed action layout');
 return {selectors,nodes,users,targets,catalog:key(catalog)};
}
function codeRanges(bytes){
 let p=8;
 const uint=()=>{
  let n=0;
  for(let j=0;j<5;j++){assert.ok(p<bytes.length);const b=bytes[p++];n+=(b&127)*2**(7*j);if(b<128)return n;}
  assert.fail('invalid Wasm size');
 };
 while(p<bytes.length){
   const tag=bytes[p++],length=uint(),end=p+length;
   assert.ok(end<=bytes.length);
   if(tag===10){
     const count=uint(),ranges=[];
     for(let i=0;i<count;i++){
       const length=uint(),start=p;p+=length;
       assert.ok(length&&p<=end&&bytes[p-1]===11);
       ranges.push({offset:start,length,bodySha256:sha(bytes.subarray(start,p))});
     }
     assert.equal(p,end);return ranges;
   }
   p=end;
 }
 assert.fail('no Wasm code section');
}
export function actionBindings(raw,inspection){
 assert.equal(sha(raw),inspection.bundleSha256);
 const doc=JSON.parse(raw),wasm=Buffer.from(doc.wasmBase64,'base64');
 assert.equal(sha(wasm),inspection.kernelSha256);
 const read=name=>JSON.parse(doc.assets['/artifacts/prism-'+name+'.json'].bodyText);
 const {kernel}=read('runtime-library'),{runtime}=read('workspace-source');
 const {selectors,nodes,users,targets,catalog}=resolveActions(kernel,runtime.services);
 const graph=origins(doc,inspection);
 const ranges=codeRanges(wasm);assert.equal(ranges.length,kernel.functions.length);
 const bodies=graph.rows.map(row=>{
   const {slot,origin,definition,abi,calls,host,reachable}=row;
   return {slot,origin,definition,abi,calls,host,reachable,...ranges[slot],binding:selectors.get(slot)??null};
 });
 const roots=kernel.exports.filter(([,kind])=>kind===0).map(([name,,id])=>{
   const entry=id-kernel.imports.length,all=new Set([entry]);
   for(const i of all)for(const target of bodies[i].calls)all.add(target);
   const closure=[...all].sort((a,b)=>a-b);
   return {name,entry,closure,unresolved:closure.filter(i=>bodies[i].origin!=='model'),closureKey:key(closure.map(i=>bodies[i]))};
 });
 return {type:'prism.action-bindings.v1',scope:'Development inspection of this candidate. No release authority or reuse of prior test results.',
   bundleSha256:sha(raw),kernelSha256:sha(wasm),catalog,nodes,users,targets,roots,bodies};
}
