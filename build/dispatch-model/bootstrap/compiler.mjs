// Rust may reorder internal functions and their literal pool when the bootstrap
// changes. Match the reviewed definitions with relocations resolved, preserving
// the ABI, literal bytes, local declarations and calls to host functions.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
export function compilerSignatures(kernel){
 const {functions,data,imports}=kernel;
 const first=434;
 const bySlot=new Map(),placements=new Map();
 for(const [i,f] of functions.entries()){
   if(i<first||!f.body)continue;
   const normalized=f.body.replace(/i32.const (\d+)\ni32.const (\d+)\ncall 15\b/g,(match,address,n)=>{
     const pair=data.find(([base,text])=>base>=2097152&&address>=base&&+address + +n<=base+text.length);
     if(!pair)return match;
     return 'literal '+JSON.stringify(pair[1].slice(address-pair[0],address-pair[0]+Number(n)));
   });
   bySlot.set(i,{type:kernel.types[f.type],locals:f.locals,body:normalized});
 }
 for(const [i,row]of bySlot){
   const body=row.body.replace(/^call (\d+)$/gm,(m,id)=>{
     const j=Number(id)-imports.length;
     if(j<0)return 'host '+imports[id][0];
     const child=bySlot.get(j);
     return child?'internal '+createHash('sha256').update(JSON.stringify(child)).digest('hex'):m;
   });
   const signature=createHash('sha256').update(JSON.stringify({...row,body})).digest('hex');
   placements.set(i,signature);
 }
 return placements;
}
export function bindCompiler(kernel,ports,symbols){
 const resolve=label=>{
   const matches=symbols.filter(([name])=>label.startsWith('$')?name===label:name.endsWith(label));
   assert.equal(matches.length,1,'Nonunique compiler symbol '+label);
   return matches[0][1];
 };
 for(const [key,decl] of Object.entries(ports)){
   if(!key.startsWith('extension:compiler.')||!decl.observers)continue;
   for(const row of Object.values(decl.observers)){
     if(row.target==='workspace_part_bytes'){
       const entries=kernel.exports.filter(([id,kind])=>id===row.target&&kind===0);
       assert.equal(entries.length,1);
       row.target=entries[0][2];
       assert.equal(kernel.functions[row.target-kernel.imports.length].derive,'transport.partBytes');
     }else{
       assert.equal(row.result,'outcome');
       row.target=resolve(row.target)+kernel.imports.length;
     }
   }
 }
 const slots=compilerSignatures(kernel);
 const used=new Set();
 for(const [label,decl] of Object.entries(ports)){
   if(!label.startsWith('compiler:'))continue;
   assert.equal(label,'compiler:'+(decl.service??decl.name));
   if(decl.symbol){
     const {symbol,type,verifiedSignature,...definition}=decl;
 
     const slot=resolve(symbol),row=kernel.functions[slot];
     assert.ok(row?.body&&!used.has(slot)&&!ports[slot]);
     if(['compiler.start','compiler.continue','compiler.finish'].includes(definition.service)){
       const [first,data]=kernel.data.find(([n])=>n===2097152);
       const id=first+data.length+5*1048576+65536+8388608;
       const offsets={id,args:id+4,index:id+8,record:id+12};
       for(const cell of Object.values(definition.changes)){
         assert.ok(Object.hasOwn(offsets,cell[1]));
         cell[1]=offsets[cell[1]];
       }
       if(definition.service==='compiler.start'||definition.service==='compiler.continue'){
         const op=definition.service==='compiler.start'?'store':'load';
         for(const key of ['id','args','index','record']){
           const width=key==='index'?(op==='store'?'8':'8_u'):'';
           assert.ok(row.body.split('\n').includes('i32.'+op+width+' offset='+offsets[key]),'Compiler state drift '+key);
         }
       }
       for(const observer of Object.values(definition.observers||{})){
         assert.equal(observer.result,'outcome');
         observer.target=resolve(observer.target)+kernel.imports.length;
       }
     }
     if(definition.observers?.advance){
       const port=definition.observers.advance;
       assert.equal(port.target,'workspace_transition');
       assert.ok(['compiler.runMachine','compiler.testMachines'].includes(definition.service));
       const entries=kernel.exports.filter(([id,kind])=>id===port.target&&kind===0);
       assert.equal(entries.length,1);
       const id=entries[0][2],fn=kernel.functions[id-kernel.imports.length];
       assert.equal(fn.derive,'builtInPrisms.uml');
       assert.deepEqual(kernel.types[fn.type],[['i32','i32'],['i32']]);
       port.target=id;
     }
     if(verifiedSignature)assert.equal(slots.get(slot),verifiedSignature,'Compiler implementation drift '+label);
     if(definition.action==='textResult'){
       const found=Array.from(row.body.matchAll(/i32.const (\d+)\ni32.const (\d+)\ncall 0\b/g));
       assert.equal(found.length,1);
       assert.equal(+found[0][2],definition.capacity);
       definition.buffer=+found[0][1];
     }
     if(type!==undefined)assert.equal(type,row.type);
     used.add(slot);
     ports[slot]={...definition,seed:createHash('sha256').update(row.body).digest('hex')};
     delete ports[label];
     continue;
   }
   const {signature,occurrence,count,...binding}=decl;
   const matches=Array.from(slots).filter(([,s])=>signature===s);
   assert.equal(matches.length,count,'Compiler ABI drift for '+decl.service);
   const [slot]=matches[occurrence];
   assert.ok(!used.has(slot)&&!ports[slot]);
   used.add(slot);
   ports[slot]={...binding,seed:createHash('sha256').update(kernel.functions[slot].body).digest('hex')};
   delete ports[label];
 }
}
