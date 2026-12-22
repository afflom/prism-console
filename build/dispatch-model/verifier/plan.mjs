// Separate development review. Check fixed caller ABI and effects without
// reading target numbers, signatures or layouts from the submitted child.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
import {canonical} from './canonical.mjs';
export const pins={
 registry:'e34b2785741d6809e70f8ef7ed35efeeebeb5fc5e6ccc42c1c261684840691f4',
 catalog:'a634cf10257d9bdfa9cff11f17945226514c07804dbb3220df9c3381f6c5729b',
 installer:'0317ba22713d059aebd4f2cfda10f61d46103385adb2afe5afd6efd241a26e3a',
 template:'9e1a4c55ccb02e59e16bdf34f2203992e3ea3274641c8cc8ad18a9644c01e2a0',
 plans:'a453b369396ae6f4f2e6a431c3f58ff9ea8171ffa781cde4858421f44bd7712e',
 gate:'10d5ab97e261ae89fcc0d53bdc53863009c6785e6ee113690446baf9686b3e61',
 document:'063110f13d65094b86015b7c54170a9fbd2d2a17fe60649a55854ecd279a4d45'
};
export function verifyAuxiliaries(ports,kernel,rules){
 for(const [index,service,pin,dependencies] of [
   [802,'compiler.planGate',pins.gate,['compiler.member']],
   [803,'compiler.planDocument',pins.document,['compiler.member','compiler.validKey','compiler.contentId','compiler.byteSequence']]
 ]){
   assert.equal(digest(rules[service]),pin);
   const port={service,kinds:'pvvv',action:'result',context:[],dependencies,layouts:[pin]};
   assert.deepEqual(kernel.functions[index],{type:4,derive:'projection',...port});
   ports['extension:'+service]=port;
 }
}
export const helpers={gate:[833,'vvv'],parameter:[518,'vv'],context:[519,'vvv'],filter:[503,'vv'],model:[521,'vvv'],changes:[523,'vvv'],document:[834,'vvv']};
export function planProjection(edit,runtime){
 const contract='expression.planning.v1',service='compiler.plan';
 const schema=['mcp.schemaContract','admission.jsonClosure'],transport='compiler.handoff';
 assert.deepEqual(edit,{contract,columns:edit.columns});
 const grouped=edit.columns[0]==='schema';
 assert.deepEqual(edit.columns,grouped?['schema',transport]:[...schema,transport]);
 const template=runtime.projectionContracts[contract];
 assert.equal(digest(template),pins.template);
 const {bindings,after,checks,result}=JSON.parse(canonical(template));
 const from=grouped?[schema,[transport]]:[...schema,transport].map(x=>[x]);
 const policy={$flatMap:{as:'section',select:{$input:'section'},where:true,from}};
 const definition={action:'result',inputs:['destination','compiler','spec','argument','depth'],
   output:{bindings:[...bindings,['policy',policy],...after],checks,value:result}};
 const observers={allocate:{result:'integer',signature:'vi',target:484},apply:{result:'applyPlan',signature:'v',target:486}};
 for(const [name,[target,signature]] of Object.entries(helpers))observers[name]={result:'checkedParts',signature,target};
 const binding={...JSON.parse(canonical({type:11,derive:'projection',service,kinds:'ppvvi',action:'result',context:[],
   dependencies:['compiler.member'],observers})),layouts:[digest(definition)]};
 return {slot:448,property:'planPolicy',definition,binding};
}
