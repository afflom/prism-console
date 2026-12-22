import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {loadHost,sourcePath} from './runtime.mjs';
import {bootstrap,define,apply} from './contracts-inputs.mjs';
import assert from 'node:assert/strict';
const raw=readFileSync('build/contracts-seed.json'),doc=JSON.parse(raw);
assert.equal(createHash('sha256').update(raw).digest('hex'),bootstrap);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const wat=op('print',Buffer.from(doc.wasmBase64,'base64')).toString();
const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "edit" (func 603))(export "plan" (func 849))(export "replay" (func 581)))');
const results=[];
for(const portable of [false,true]){
 const env=host.createHostEnv(),mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
 const fresh=()=>JSON.parse(doc.assets[sourcePath].bodyText);
 const source=fresh(),root=env.alloc(source);
 const call=(name,edit)=>env.get(instance.exports[name](root,env.alloc(edit)));
 const accept=e=>assert.deepEqual(call('edit',e),{value:true});
 const refused=[];
 function reject(e,reason){
   const before=JSON.stringify(source.graph.authoring);
   assert.deepEqual(call(e.op==='applyContract'?'plan':'edit',e),{error:reason},JSON.stringify(e));
   assert.equal(JSON.stringify(source.graph.authoring),before);
   refused.push(reason);
 }
 accept(define);
 assert.deepEqual(call('plan',apply),{edits:[{op:'setFlowPolicy',field:'initialCredits',value:6},{op:'setFlowPolicy',field:'maxCredits',value:6}]});
 accept({op:'defineContract',control:'Brand',value:['setTitle','setClientName']});
 assert.deepEqual(call('plan',{op:'applyContract',control:'Brand',value:'Shared name'}),{edits:[{op:'setTitle',value:'Shared name'},{op:'setClientName',value:'Shared name'}]});
 const invalid='INVALID_EDIT_CONTRACT',unavailable='CONTRACT_NAME_UNAVAILABLE';
 for(const control of ['','prototype','constructor','__proto__','A.B','A1','A'.repeat(33),0,{},null])
   reject({...define,control},invalid);
 for(const key of ['slot','authority','body','service','path','layouts','dependencies','graph','releaseReady'])
   reject({...define,control:'Unexpected',[key]:1},invalid);
 for(const value of [[],['setTitle','setTitle'],['setTitle',define.value[0]],['setProjection/compiler.editOne'],['unknown'],['applyContract'],['__proto__'],['toString'],[{}],[42],['setTitle','setTitle','setTitle','setTitle','setTitle']])
   reject({...define,control:'Invalid',value},'INVALID_CONTRACT_TARGETS');
 reject(define,unavailable);
 for(const value of ['6',true,{},[],null])reject({...apply,value},'CONTRACT_VALUE_TYPE');
 reject({...apply,control:'Missing'},'UNKNOWN_EDIT_CONTRACT');
 for(const k of 'ABCDEFGHIJKLMN')accept({...define,control:k});
 assert.equal(Object.keys(source.graph.authoring.contracts).length,16);
 reject({...define,control:'Overflow'},unavailable);
 const execute=edits=>{
   const s=fresh(),address=env.alloc(s);
   const result=env.get(instance.exports.replay(address,env.alloc({edits,expectedSource:doc.manifest.sourceBlake3}),env.alloc(doc.manifest.sourceBlake3),env.alloc({})));
   return {result,policy:s.models['/artifacts/flow-control-model.json'].backpressurePolicy};
 };
 const {result,policy}=execute([define,apply]);
 assert.equal(result.error,undefined);assert.deepEqual([policy.initialCredits,policy.maxCredits],[6,6]);
 const failed=execute([define,{...apply,value:0}]);
 assert.equal(failed.result.error,'INVALID_FLOW_POLICY_VALUE');
 assert.deepEqual([failed.policy.initialCredits,failed.policy.maxCredits],[4,8]);
 results.push({engine:portable?'portable':'native',refusals:refused.length,limit:16,applied:[policy.initialCredits,policy.maxCredits],invalid:failed.result.error});
 console.log(results.at(-1));
}
writeFileSync('build/contracts-abi.json',JSON.stringify({bootstrap,results},null,2)+'\n');
