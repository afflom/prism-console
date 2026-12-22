// Differential migration evidence. Expose only the replaced functions on
// temporary test instances. Keep the production export table unchanged.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {loadHost,sourcePath} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const input=fs.readFileSync(process.argv[2]||'../generation-v109-dev/build/bundle.json');
assert.equal(sha(input),'005daa2bcfbce286493b750a756eede68ebea581f265b58a51528e4e1c589d80');
const raw=fs.readFileSync('build/bundle.json'),candidate=JSON.parse(raw);
const host=await loadHost(candidate.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const source=JSON.parse(candidate.assets[sourcePath].bodyText);
const model=source.models['/simd-lowering-manifest.json'],width=source.graph.transport.partBytes;
const abi={replay:550,editOne:572,machineProgram:556,vectorPrograms:554,part:564};
function expose(doc,old){
 const k=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
 const run=(cmd,bytes)=>execFileSync('wasm-tools',[cmd,'-'],{input:bytes,maxBuffer:20<<20});
 const wat=run('print',Buffer.from(doc.wasmBase64,'base64')).toString();
 const tests=Object.entries(abi).map(([name,slot])=>{
   if(old)assert.ok(k.functions[slot].body);
   else assert.equal(k.functions[slot].service,'compiler.'+name);
   return '(export "'+name+'" (func '+(slot+k.imports.length)+'))';
 });
 return run('parse',wat.slice(0,wat.lastIndexOf(')'))+tests.join('\n')+')');
}
const previous=expose(JSON.parse(input),true),current=expose(candidate,false);
async function subject(bytes,old,portable){
 const env=host.createHostEnv();
 const module=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(module,env.imports);
 env.attach(instance);
 return (name,values)=>{
   const args=structuredClone(values),params=args.map(v=>env.alloc(v));
   const invoke=instance.exports[name],addr=800000;
   if(!old)return {outcome:env.get(invoke(...params)),args};
   const view=new DataView(instance.exports.memory.buffer);
   view.setUint32(addr,0,true);view.setUint32(addr+4,0,true);
   invoke(addr,...params);
   const ptr=view.getUint32(addr,true),v=view.getUint32(addr+4,true);
   const outcome=ptr?{error:Buffer.from(view.buffer,ptr,v).toString()}:{value:name==='editOne'?true:env.get(v)};
   return {outcome,args};
 };
}
const rows=[],kernel=names=>({imports:[],exports:names.map((n,i)=>[n,0,i]),functions:names.map(predicate=>predicate==='workspace_transition'?{derive:'builtInPrisms.uml'}:{derive:'vector',predicate})});
const original=await subject(previous,true,false);
for(const portable of [false,true]){
 const candidateCall=await subject(current,false,portable);
 function compare(name,label,args){
   const old=original(name,args),next=candidateCall(name,args);
   const summary=x=>sha(JSON.stringify(x));
   // The Rust helper wrote a digest into the transient report before
   // validating the range. The new request leaves it intact on failure.
   const changed=name==='part'&&args[0]!=null&&['EXPECTED_UNSIGNED_INTEGER','UNKNOWN_PART'].includes(old.outcome.error);
   if(changed){
     assert.deepEqual(next.outcome,old.outcome);
     const prior=structuredClone(args);
     assert.deepEqual(next.args,prior);
     prior[2].artifactBlake3='blake3:'+host.blake3Hex(Buffer.from(args[0]));
     assert.deepEqual(old.args,prior);
   }else if(summary(old)!==summary(next)){
     console.error('Divergence',name,label,old.outcome?.error,next.outcome?.error);
     assert.deepEqual(next,old);
   }
   rows.push({portable,name,label,sha256:summary(next),original:summary(old),error:next.outcome.error,deferredDigest:changed});
   return next;
 }
 const ui={builtInPrisms:source.models['/artifacts/console-ui-model.json'].builtInPrisms};
 const target=kernel(['workspace_transition']);
 const machine=compare('machineProgram','valid',[target,ui]);
 assert.match(machine.args[0].functions[0].body,/i32.const -1$/);
 const changed=structuredClone(ui);
 changed.builtInPrisms[0].facets.uml.transitions[0].to='OfflineReady';
 assert.notEqual(compare('machineProgram','changed',[target,changed]).args[0].functions[0].body,machine.args[0].functions[0].body);
 compare('machineProgram','missing export',[kernel([]),ui]);
 compare('machineProgram','wrong target',[kernel(['another']),ui]);
 compare('machineProgram','bad machine',[target,{builtInPrisms:[{}]}]);
 const targets=kernel(Object.keys(model.predicates));
 const vector=compare('vectorPrograms','five predicates',[targets,model]);
 assert.ok(vector.args[0].functions.every(f=>f.body.length>0));
 const wrong=structuredClone(targets);wrong.functions[1].predicate='wrong';
 compare('vectorPrograms','predicate binding',[wrong,model]);
 compare('vectorPrograms','missing export',[kernel([]),model]);
 compare('vectorPrograms','width',[targets,{...model,targetVectorLanes:2}]);
 const vectorFault=structuredClone(model);vectorFault.predicates.verify_kappa_simd.bytes=17;
 compare('vectorPrograms','length',[targets,vectorFault]);
 const root={parentRevision:'demo',runtime:{services:{demo:{inputs:[],output:{words:['a','b'],title:'Original'}}}}};
 const change=(path,value)=>({op:'setProjection',service:'demo',path,value});
 const edits=[change(['words',0],'Changed'),change(['title'],'Second')];
 const ok=compare('editOne','array',[root,edits[0]]);
 assert.deepEqual(ok.args[0].runtime.services.demo.output.words,['Changed','b']);
 for(const [label,path,value]of [['field',['title'],'Updated'],['type',['title'],5],['missing',['words',2],'x'],['string key',['words','1'],'x'],['reserved',['__proto__'],'x'],['negative',['words',-1],'x']])
   compare('editOne',label,[root,change(path,value)]);
 const patch={edits,expectedSource:'v1'};
 const revision=compare('replay','create',[root,patch,'v1',{}]).outcome.value;
 const {checkpoint,checkpointBlake3}=revision;
 const restore={expectedSource:'v1',checkpoint,checkpointBlake3};
 compare('replay','restore',[root,restore,'v1',{}]);
 compare('replay','append',[root,{...restore,edits:[change(['words',1],'tail')]},'v1',{}]);
 compare('replay','wrong digest',[root,{...restore,checkpointBlake3:'wrong'},'v1',{}]);
 const bad={...checkpoint,resultSource:'wrong'};
 compare('replay','replayed digest',[root,{...restore,checkpoint:bad,checkpointBlake3:'blake3:'+host.blake3Hex(Buffer.from(canonical(bad)))},'v1',{}]);
 compare('replay','partial failure',[root,{...patch,edits:[...edits,change(['no'],'bad'),change(['words',0],'later')]},'v1',{}]);
 const payloads=[null,'','a'.repeat(width-1)+'λ🙂',Buffer.alloc(width,1),Buffer.alloc(width+1,2),Buffer.alloc(2*width,3)];
 for(const [i,payload]of payloads.entries())for(const index of [0,1,2,-1,0.5]){
   compare('part',i+' at '+index,[payload,{index},{servingPartBytes:width}]);
 }
 console.log(portable?'Portable':'Native',rows.filter(r=>r.portable===portable).length,'outcomes matched,',rows.filter(r=>r.portable===portable&&r.deferredDigest).length,'rejected reads avoided a premature digest write');
}
fs.writeFileSync('build/lowering-report.json',JSON.stringify({parent:sha(input),bundleSha256:sha(raw),rows},null,2)+'\n');
