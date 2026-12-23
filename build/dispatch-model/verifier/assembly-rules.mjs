// Only sealed action catalogs may replace the assembly helpers.
// Reconstruct the binding table and render the subset independently of the VM.
import {catalogDigest,catalogFor,isCore,evaluatorCalls,calls,binaryLinks} from './core.mjs';
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const writerPin='d1ff4bb08c415abadadd4104974fc36b6cc3236cd4920c016a06115eb3e24ff3';
export const componentPin='ee3b82d99ce5f19984cc1c7025efc8fa9cb607ec3c527b18bfd3c969c2326c35';
const components=[
 [529,1,'componentFrame','v','record','69049158ba63ddd6688081be0ca050d0617694ee244fad8b8635c4ec95f0a9b1'],
 [519,5,'deniedHost','ppv','destination writer kernel','a764fa48146403896db3b80dca678b01feaf4a8aad692240c1ad2dcb485da6bc'],
 [524,11,'commandModule','ppvvv','destination writer exports machines part','f3095f9c1d56774f6963bf27b3259a68cc1275e6253d995577f7bfa586743f2f'],
 [528,5,'componentInterfaces','ppv','destination writer model','99ab45e2b6263260edc03347aca955772c2af109b3ec10fe7ee21ed4546cd0c8']
];
const entries=[
 [495,4,'findOctet','pipi','destination octet bytes length'],
 [529,1,'nextPair','p','cursor'],
 [533,5,'countOperand','ppi','destination bytes length'],
 [535,5,'hexOperand','ppi','destination bytes length'],
 [532,8,'nextField','pp','destination cursor'],
 [531,4,'writeTypes','ppvi','destination writer types grouped'],
 [501,5,'validateText','ppi','destination bytes length'],
 [594,0,'decimalHigh','iii','high low digit'],
 [534,5,'signedOperand','ppi','destination bytes length']
];
export const assemblySlots=entries.map(([slot])=>slot);
export function writerPorts(catalog,rules,profile){
 const withComponent=profile==='components-trial'||isCore(profile);
 assert.equal(catalogDigest(catalog),isCore(profile)?catalogFor(profile):withComponent?componentPin:writerPin);
 const ports=entries.filter(([slot])=>!withComponent||slot!==529).map(([slot,type,action,kinds,names])=>{
   const service='compiler.'+action;
   const plan=catalog.actions.actions[action];
   assert.deepEqual([plan.kinds,plan.service,plan.sealed],[kinds,service,true]);
   const definition={action,inputs:names.split(' '),output:plan.exact};
   const port={service,kinds,action,context:[],dependencies:[],layouts:[digest(definition)]};
   return {definition,port,slot,type};
 });
 if(withComponent)for(const [slot,type,name,kinds,inputs,pin] of components){
   const service='compiler.'+name,definition=rules[service];
   const action=slot===529?'return':'componentSection';
   assert.equal(digest(definition),pin);
   assert.deepEqual([definition.action,definition.inputs],[action,inputs.split(' ')]);
   const dependencies=slot===529?[]:['compiler.componentFrame','compiler.byteSequence'];
   ports.push({definition,slot,type,port:{service,kinds,action,context:[],dependencies,layouts:[pin]}});
 }
 return ports;
}
const ops={
 str_slice:'call 2',str_concat:'call 3',json_push:'call 18',json_keys:'call 23',json_clone:'call 25',json_del:'call 27',json_stringify:'call 7',negative:'i32.lt_s',
 sum:'i32.add',difference:'i32.sub',intersection:'i32.and',union:'i32.or',shiftLeft:'i32.shl',shiftRight:'i32.shr_u',
 empty:'i32.eqz',equal:'i32.eq',distinct:'i32.ne',atEnd:'i32.ge_u',before:'i32.lt_u',after:'i32.gt_u',within:'i32.le_u',
 octet:'i32.load8_u',writeByte:'i32.store8',chooseValue:'select',result:'return',repeat:'br 0',repeatIf:'br_if 0',
 json_new_obj:'call 4',json_get:'call 17',json_set:'call 10',discard:'drop',json_from_i32:'call 28',mem_to_str:'call 15',mem_to_bytes:'call 21',
 'link.digestHex':'call 224',...Object.fromEntries(Object.entries(binaryLinks).map(([k,v])=>['link.'+k,'call '+v])),
 json_to_i32:'call 12',val_eq:'call 5',val_len:'call 1',json_at:'call 20',json_type:'call 13'
};
const mem={loadWide:'i64.load',storeAt:'i32.store',wordAt:'i32.load',storeByte:'i32.store8',byteAt:'i32.load8_u'};
export function renderWriter(spec,{temp,push,constant,emit,output,documentBuffer}){
 const locals=new Map(spec.locals.map(name=>[name,temp()]));
 function walk(node){
   if(Number.isInteger(node))return push('i32.const',node);
   const [tag,x,y,z]=node;
   switch(tag){
   case 'read':case 'bind':case 'capture':
     assert.ok(locals.has(x));
     if(tag!=='read')walk(y);
     return push({read:'local.get',bind:'local.set',capture:'local.tee'}[tag],locals.get(x));
   case 'scratch':assert.ok([32000,32016,32040].includes(x));return push('i32.const',documentBuffer+x);
   case 'actionCall':
     if(spec.service==='compiler.expandPlan'){
       const name=x.slice(9);assert.equal(x,'compiler.'+name);assert.ok(Object.hasOwn(evaluatorCalls,name));
       node.slice(2).forEach(walk);return push('call',evaluatorCalls[name]);
     }
     if(spec.service==='compiler.assembleImage'){
       const name=x.slice(9);assert.equal(x,'compiler.'+name);assert.ok(Object.hasOwn(calls,name));
       node.slice(2).forEach(walk);return push('call',calls[name]);
     }
     assert.deepEqual([spec.service,x,node.length],['compiler.signedOperand','compiler.decimalHigh',5]);
     node.slice(2).forEach(walk);return push('call 625');
   case 'parameter':return push('local.get',x);
   case 'outputProperty':assert.ok(Object.hasOwn(output,x));return emit(output[x]);
   case 'outputSpan':return push(constant(output[x]).replace(/ call 15$/,''));
   case 'literal':return push(constant(x));
   case 'guard':
     walk(x);push('if');walk(y);if(z!==undefined){push('else');walk(z)}return push('end');
   case 'leaveIf':walk(x);return push('br_if',y);
   case 'unit':return;
   case 'sequence':return node.slice(1).forEach(walk);
   case 'scope':case 'cycle':push(tag==='scope'?'block':'loop');node.slice(1).forEach(walk);return push('end');
   }
   if(Object.hasOwn(mem,tag)){node.slice(2).forEach(walk);return push(mem[tag]+' offset='+x)}
   assert.ok(Object.hasOwn(ops,tag),tag);
   node.slice(1).forEach(walk);push(ops[tag]);
 }
 walk(spec.body);
}
