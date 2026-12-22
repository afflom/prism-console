import {canonical} from './canonical.mjs';
export const componentPath='/artifacts/prism-machine.wasm';

// Render the independently defined component interface and transition checks.
export function componentWat(k,src,wasm,printWat){
 const machines=src.models['/artifacts/console-ui-model.json'].builtInPrisms;
 const contract={path:componentPath,command:'wasi:cli/run@0.2.0',hostAccess:'deny',
   exports:{transition:'workspace_transition','part-bytes':'workspace_part_bytes'},checks:['transport.partBytes','builtInPrisms.uml']};
 if(canonical(src.graph.component)!==canonical(contract))throw Error('Unsupported machine component interface');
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
 const guest=printWat(wasm,12<<20).replace(/^\(module/,'(core module');
 const adapter=['(core module (import "prism" "workspace_transition" (func (param i32 i32) (result i32))) (import "prism" "workspace_part_bytes" (func (result i32)))','(func (export "run") (result i32)',...checks,'i32.const 0))'].join('\n');
 return ['(component','(core module',...denials,')',guest,adapter,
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
}
