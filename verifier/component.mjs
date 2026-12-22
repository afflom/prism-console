import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
export const componentPath='/artifacts/prism-machine.wasm';
const hash=b=>createHash('sha256').update(b).digest('hex');
// Rebuild the outer component in the text format. Its kernel must already
// match the independently assembled core. Compare all modules byte for byte.
export function assembleComponent(k,src,wasm) {
const machines=src.models['/artifacts/console-ui-model.json'].builtInPrisms;
assert.deepEqual(src.graph.component,{path:componentPath,command:'wasi:cli/run@0.2.0',hostAccess:'deny',
  exports:{transition:'workspace_transition','part-bytes':'workspace_part_bytes'},checks:['transport.partBytes','builtInPrisms.uml']});
const q=JSON.stringify;
const denials=k.imports.map(([name,type])=>{
 const [params,results]=k.types[type];
 return '(func (export '+q(name)+') (param '+params.join(' ')+') (result '+results.join(' ')+') unreachable)';
});
const checks=['(if (i32.ne (call 1) (i32.const '+src.graph.transport.partBytes+')) (then i32.const 1 return))'];
for(const [i,m]of machines.entries()){
 const {transitions,states}=m.facets.uml,events=[...new Set(transitions.map(x=>x.event))];
 for(const [j,state] of states.entries())for(const [e,event] of events.entries()){
  const edge=transitions.find(t=>t.from===state&&t.event===event);
  const expected=edge?i*256+states.indexOf(edge.to):-1;
  checks.push('(if (i32.ne (call 0 (i32.const '+(i*256+j)+') (i32.const '+e+')) (i32.const '+expected+')) (then i32.const 1 return))');
 }
}
const guest=execFileSync('wasm-tools',['print','-'],{input:wasm,maxBuffer:12<<20}).toString().replace(/^\(module/,'(core module');
const adapter=['(core module (import "prism" "workspace_transition" (func (param i32 i32) (result i32))) (import "prism" "workspace_part_bytes" (func (result i32)))','(func (export "run") (result i32)',...checks,'i32.const 0))'].join('\n');
const wat=['(component','(core module',...denials,')',guest,adapter,
 '(core instance (instantiate 0))',
 '(core instance (instantiate 1 (with "uor_host" (instance 0))))',
 '(core instance (instantiate 2 (with "prism" (instance 1))))',
 '(alias core export 1 "workspace_transition" (core func))',
 '(alias core export 1 "workspace_part_bytes" (core func))',
 '(alias core export 2 "run" (core func))',
 '(func (param "state" u32) (param "event" u32) (result s32) (canon lift (core func 0)))',
 '(func (result u32) (canon lift (core func 1)))',
 '(func (result (result)) (canon lift (core func 2)))',
 '(instance (export "run" (func 2)))',
 '(export "transition" (func 0))',
 '(export "part-bytes" (func 1))',
 '(export "wasi:cli/run@0.2.0" (instance 0)))'].join('\n');

const expected=execFileSync('wasm-tools',['parse','-'],{input:wat,maxBuffer:2<<20});
assert.equal(expected.indexOf(wasm),expected.lastIndexOf(wasm));
assert.ok(expected.includes(wasm));
return expected;
}
export function checkComponent(component,expected,wasm,partBytes,pin){
 const bytes=Buffer.from(component);
 // Fail closed before a runtime invocation on foreign or malformed code.
 const test=(args,input)=>spawnSync('wasm-tools',args,{input,timeout:15000});
 if(test(['validate','--features=simd','-'],wasm).status!==0||test(['validate','--features=simd','-'],bytes).status!==0)return false;
 const wit=test(['component','wit'],bytes);
 if(wit.status!==0||!bytes.equals(expected))return false;
 const text=wit.stdout.toString();
 if(!text.includes('export wasi:cli/run@0.2.0;')||!text.includes('run: func() -> result;')||
    !text.includes('export transition: func(state: u32, event: u32) -> s32;')||
    !text.includes('export part-bytes: func() -> u32;')||text.includes('import '))return false;
 return executeComponent(bytes,pin,run=>run([],'')&&run(['--invoke','part-bytes()'],partBytes)&&
   run(['--invoke','transition(0, 0)'],1)&&run(['--invoke','transition(0, 2)'],-1));
}
export function executeComponent(bytes,pin,inspect){
 const runtime=execFileSync('which',['wasmtime'],{encoding:'utf8'}).trim();
 assert.equal(hash(fs.readFileSync(runtime)),pin.sha256);
 assert.equal(execFileSync(runtime,['--version'],{encoding:'utf8'}).trim(),pin.version);
 const directory=fs.mkdtempSync('build/wasi-'),path=directory+'/guest.wasm';
 try{
   fs.writeFileSync(path,bytes,{mode:0o600,flag:'wx'});
   return inspect((args,output)=>{
     const proc=spawnSync(runtime,['run',...args,path],{timeout:15000});
     return proc.status===0&&proc.stdout.toString().trim()===String(output);
   });
 }finally{fs.rmSync(directory,{recursive:true,force:true})}
}
export function reviewComponent(report,candidate,inspection,policy,diagram,editedBundle) {
 const payload=fs.readFileSync('build/machine.wasm');
 const altered=Buffer.from(payload);
 const position=altered.lastIndexOf(Buffer.from([0x10,1,0x41,0xc0,0xbb,1,0x47]));
 assert.ok(position>0);
 altered[position+3]^=1;
 const width=JSON.parse(candidate.assets['/artifacts/prism-workspace-source.json'].bodyText).graph.transport.partBytes;
 const count=Math.ceil(payload.length/width);
 const parts=[0,count-1].map(i=>[i,count,hash(payload.subarray(i*width,(i+1)*width))]);
 const results=[false,true].map(edited=>{
   const cases=[];
   // These nine published machines share the summon, cache_shell and resume
   // lifecycle. Only the compiler's summon destination changes in the fork.
   for(let i=0;i<9;i++){
     const base=i*256;
     for(let state=0;state<3;state++)for(let event=0;event<3;event++){
       const next=state!==event?-1:base+(state===1||edited&&i===6&&state===0?2:1);
       cases.push([base+state,event,next]);
     }
   }
   return {component:edited?diagram.editedComponent:inspection.built.componentSha256,
     kernel:edited?diagram.editedKernel:inspection.kernelSha256,bundle:edited?editedBundle:inspection.bundleBlake3,partBytes:width,cases};
 });
 assert.notEqual(results[0].component,results[1].component);
 assert.deepEqual(report,{bundleSha256:inspection.bundleSha256,pin:policy.wasmtime,portable:hash(payload),parts,results,altered:hash(altered)});
 return {component:results[0].component,editedComponent:results[1].component,pairs:results.reduce((sum,r)=>sum+r.cases.length,0)};
}
