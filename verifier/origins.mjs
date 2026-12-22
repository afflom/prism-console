// Derive dependencies from the sealed binary. Distinguish generated bodies
// from generated bodies whose callees still contain inherited instructions.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {frontier} from "./frontier.mjs";
export function origins(candidate,inspection){
 const bytes=Buffer.from(candidate.wasmBase64,'base64');
 const hash=data=>createHash('sha256').update(data).digest('hex');
 assert.equal(hash(bytes),inspection.kernelSha256);
 const {kernel}=JSON.parse(candidate.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const mod=new WebAssembly.Module(bytes);
 const imports=WebAssembly.Module.imports(mod);
 assert.deepEqual(imports.map(x=>[x.module,x.name,x.kind]),kernel.imports.map(([name])=>['uor_host',name,'function']));
 const start=imports.length;
 const wat=execFileSync('wasm-tools',['print','-'],{input:bytes,maxBuffer:16<<20}).toString();
 const rows=[];
 let active;
 for(const line of wat.split('\n')){
   if(line.startsWith('  (func ')){
     const signature=/^  \(func \(;(\d+);\) \(type (\d+)\)/.exec(line);
     const slot=rows.length;
     assert.equal(Number(signature[1]),slot+start);
     const f=kernel.functions[slot];
     assert.equal(Number(signature[2]),f.type);
     const origin=f.fragments?'mixed':f.derive?'model':slot<434?'application':'compiler';
     active={slot,origin,definition:f.service??f.derive??null,abi:kernel.types[f.type],calls:[],host:[],instructions:0};
     rows.push(active);
   }else if(line.startsWith('  ('))active=null;
   if(!active||!line.startsWith('    ')||!/^[a-z]/.test(line.trim()))continue;
   const instruction=line.trim().split(/[ )]/);
   active.instructions++;
   if(instruction[0]==='call'){
     const target=Number(instruction[1]);
     assert.ok(Number.isInteger(target)&&target>=0&&target<kernel.functions.length+start);
     if(target<start)active.host.push(imports[target].name);
     else active.calls.push(target-start);
   }else assert.ok(!/^(?:return_call|call_|ref\.func)/.test(instruction[0]),'Unsupported call edge');
 }
 assert.equal(rows.length,inspection.built.functions);
 const entries=Object.fromEntries(kernel.exports.filter(([,kind])=>kind===0).map(([name,,n])=>[name,n-start]));
 assert.deepEqual(Object.keys(entries),WebAssembly.Module.exports(mod).filter(x=>x.kind==='function').map(x=>x.name));
 const closure=roots=>{
   const found=new Set(roots);
   for(const n of found)for(const fn of rows[n].calls)found.add(fn);
   return [...found];
 };
 const dependencies=roots=>closure(roots).filter(n=>rows[n].origin!=='model').length;
 const reachable=new Set(closure(Object.values(entries)));
 for(const row of rows){
   row.calls=[...new Set(row.calls)].sort((a,b)=>a-b);
   row.host=[...new Set(row.host)].sort();
   row.reachable=reachable.has(row.slot);
   if(row.origin==='model')row.importedDependencies=dependencies(row.calls);
 }
 const unresolved=rows.filter(r=>r.origin!=='model');
 assert.equal(unresolved.length,inspection.unresolved.libraryFunctions);
 const summary={modeled:rows.length-unresolved.length,modeledWithoutImportedCallees:rows.filter(r=>r.importedDependencies===0).length,
  importedOrMixed:unresolved.length,reachableImportedOrMixed:unresolved.filter(r=>r.reachable).length,
  hostFunctions:start,unreachable:rows.filter(r=>!r.reachable).map(r=>r.slot)};
 return {kernelSha256:inspection.kernelSha256,scope:'Static direct calls in kernel.wasm. Host imports are separate. Reachability does not establish execution.',summary,entries,rows,frontier:frontier(rows,entries)};
}
