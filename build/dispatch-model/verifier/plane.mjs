import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export function synthesize(kernel,source,context,constant,sharedContext=false,parts=false) {
 const slot=kernel.functions[425];
 assert.deepEqual(slot,{type:16,derive:'controlPlane'});
 const m=source.runtime.controlPlane;
 assert.equal(m.type,'prism.control-plane.v1');
 const code=[],add=(...parts)=>code.push(...parts);
 const ref=([origin,...keys])=>{
   if(origin==='version'){assert.equal(keys.length,0);return constant(source.version)}
   const pos={rules:1,patterns:2,catalog:3,edge:4,manifest:6}[origin];
   assert.ok(pos&&keys.length<=3);
   return ['local.get '+pos,...keys.map(k=>constant(k)+' call 17')].join(' ');
 };
 const mapped=(fields,count=false)=>{
   for(const [k,path] of Object.entries(fields))add('local.get 8',constant(k),ref(path),count?'call 1 call 28':'','call 10 drop');
 };
 const refuse=()=>add('if',constant('{"synthesized":false,"code":"REBUILD_WORKSPACE_REQUIRED"}'),'call 6 return end');
 for(const slot of [1,2,3,4,6]){add('local.get '+slot,'call 13 i32.const 5 i32.ne');refuse()}
 assert.equal(m.expected.kernelSha256.join('.'),'edge.sha256');
 for(const [k,path] of Object.entries(m.expected)){
   add('local.get 0',constant(k),'call 17 local.tee 9 if local.get 9',ref(path),'call 5 i32.eqz');refuse();add('end');
 }
 for(const k of ['ruleTable','patternsModel','standardsCatalog','mcpSnapshot','kernelChunks','kernelBundleBlake3']){
   add('local.get 0',constant(k),'call 17');refuse();
 }
 const span=s=>constant(s).replace(/ call 15$/,'');
 const names=['edge-kernel-manifest','uor-kernel-bundle-manifest','agent-operating-context','runtime-capabilities','prism-media-projections','emission-policy'];
 assert.deepEqual(m.documents.map(d=>d.path),[...names.map(s=>'/artifacts/'+s+'.json'),'/mcp-manifest.json']);
 assert.deepEqual(m.documents.map(d=>d.from),['edge','model','context','model','model','model','manifest']);
 add('call 4 local.set 7');
 for(const {path,from,target,stamp,fields} of m.documents){
   if(sharedContext&&from==='context'){
     assert.equal(stamp,'kappa');
     assert.equal(fields,undefined);
     const kappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical(context)))).toString('hex');
     const {workspaceGraph,...profile}=context;
     add(constant(JSON.stringify(parts?profile:context)),'call 6 local.set 8');
     if(parts){
       const {authoring,...shape}=workspaceGraph;
       add('local.get 8',constant('workspaceGraph'),constant(JSON.stringify(shape)),'call 6 call 10 drop');
       add('local.get 8',constant('workspaceGraph'),'call 17',constant('authoring'),constant(JSON.stringify(authoring)),'call 6 call 10 drop');
     }
     add('local.get 8',constant(stamp),constant(kappa),'call 10 drop');
     add('local.get 7',constant(path),span(path),'local.get 8',span(target),'call 392 call 10 drop');
     continue;
   }
   if(from==='edge'||from==='manifest')add('local.get '+(from==='edge'?4:6));
   else{
     const doc=structuredClone(from==='context'?context:source.models[path]);
     if(stamp){
       delete doc[stamp];
       doc[stamp]='blake3:'+Buffer.from(blake3(Buffer.from(canonical(doc)))).toString('hex');
     }
     add(constant(JSON.stringify(doc)),'call 6');
   }
   add('local.set 8');
   if(fields)mapped(fields);
   add('local.get 7',constant(path),span(path),'local.get 8',span(target),'call 392 call 10 drop');
 }
 add('call 4 local.set 8');
 for(const [k,expr] of Object.entries({synthesized:'i32.const 1 call 24',artifactCount:'i32.const 7 call 28',artifacts:'local.get 7',evaluatedBy:null})){
   add('local.get 8',constant(k),expr??constant(m.evaluatedBy),'call 10 drop');
 }
 mapped(m.summary);mapped(m.counts,true);add('local.get 8');
 kernel.functions[425]={type:slot.type,locals:['i32','i32','i32'],body:code.join(' ')};
}
