// Independent structural derivation for pure record extractions. No submitted
// layouts, helper bodies or caller substitutions are accepted as inputs.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
import {pins} from './plan.mjs';
export const installerPin='f737bbc4d7636210af29327b69fc94327cfd684d59355d56a569d55aa40e6079';
const helper='compiler.factorRecord',helperPin='61a79b6bee9e5b1876ff532e1367f276d8b86fc22cbba3232b582da302f77432';
const input=$input=>({$input});
function derive(original,intent){
 const {source,name,columns}=intent;
 assert.deepEqual(intent,{contract:'factor.record.v1',name,source,columns});
 assert.match(source,/^compiler\./);assert.match(name,/^[A-Za-z]{1,32}$/);
 assert.ok(Array.isArray(columns)&&columns.length&&columns.length<=16&&new Set(columns).size===columns.length);
 const {inputs,output}=original;
 assert.deepEqual(original,{action:'return',inputs,output});
 assert.ok(inputs.length>=1&&inputs.length<=3&&!inputs.includes('selectedMembers'));
 assert.ok(output&&typeof output==='object'&&!Array.isArray(output)&&Object.keys(output).every(k=>!k.startsWith('$')));
 for(const k of columns)assert.ok(typeof k==='string'&&Object.hasOwn(output,k));
 const service='compiler.record.'+name;
 const definition={action:'return',inputs,output:Object.fromEntries(columns.map(k=>[k,output[k]]))};
 const use={$project:[service,...inputs.map(input)]};
 const remapped=Object.fromEntries(Object.entries(output).map(([k,v])=>[k,columns.includes(k)?{$get:[input('selectedMembers'),k]}:v]));
 const caller={...original,output:{$let:[['selectedMembers',use],remapped]}};
 return {definition,caller,service};
}
export function installFactor(source,lib,intent){
 const slots=lib.kernel.functions,rules=source.runtime.services,target=intent.source;
 const old=slots.find(f=>f.service===target),previous=rules[target];
 const {definition,caller,service}=derive(previous,intent);
 assert.ok(!Object.hasOwn(rules,service));
 assert.deepEqual(old,{type:old.type,derive:'projection',service:target,kinds:'v'.repeat(previous.inputs.length),
  action:'return',context:[],dependencies:[],layouts:[digest(previous)]});
 rules[target]=caller;rules[service]=definition;
 slots.push({...old,service,layouts:[digest(definition)]});
 old.dependencies=[service];old.layouts=[digest(caller)];
 return service;
}
export function recordBindingReview({intent,original,port}){
 const {caller,definition,service}=derive(original,intent);
 return {source:intent.source,columns:intent.columns,previousLayout:port.layouts[0],
   callerLayout:digest(caller),newDependency:service,dependencyLayout:digest(definition)};
}

// The installed compiler may extract another record from a previously
// generated helper. Check the original declarations first, then apply the
// reviewed transformations in order. Neither the draft nor its bundle is
// a source of new port privileges.
export function reviewRecordPorts(kernel,rules,changes,reviewParent){
 const parentRules={...rules},parentSlots=[...kernel.functions];
 for(const {intent,original,port,index:expectedSlot} of changes.toReversed()){
   const {caller,definition,service}=derive(original,intent);
   const index=parentSlots.findIndex(row=>row.service===intent.source);
   const added=parentSlots.findIndex(row=>row.service===service);
   assert.ok(index>=0&&added>index);
   assert.equal(added,expectedSlot);
   assert.deepEqual(parentRules[intent.source],caller);
   assert.deepEqual(parentRules[service],definition);
   assert.deepEqual(parentSlots[index],{...port,dependencies:[service],layouts:[digest(caller)]});
   assert.deepEqual(parentSlots[added],{...port,service,layouts:[digest(definition)]});
   parentSlots.splice(added,1);
   parentSlots[index]=port;
   parentRules[intent.source]=original;
   delete parentRules[service];
 }
 const declared=reviewParent({...kernel,functions:parentSlots},parentRules);
 const fixed=Object.entries(declared).filter(([key])=>!key.startsWith('extension:'));
 const extensions=Object.entries(declared).filter(([key])=>key.startsWith('extension:'));
 const firstExtension=parentSlots.length-extensions.length;
 for(const {intent,original,port,index} of changes){
   const {caller,definition,service}=derive(original,intent);
   const key='extension:'+intent.source;
   const {type,derive:method,...binding}=port;
   assert.equal(method,'projection');
   const position=extensions.findIndex(([name])=>name===key);
   assert.ok(position>=0&&index>position+firstExtension&&index<=extensions.length+firstExtension);
   assert.deepEqual(extensions[position][1],binding);
   extensions[position]=[key,{...binding,dependencies:[service],layouts:[digest(caller)]}];
   extensions.splice(index-firstExtension,0,['extension:'+service,{...binding,service,layouts:[digest(definition)]}]);
 }
 return Object.fromEntries([...fixed,...extensions]);
}
export function verifyFactors(ports,kernel,rules,{edits,originals,measures}){
 const installer=ports['extension:compiler.installProjection'],instruction=rules[installer.service];
 assert.equal(digest({...instruction,output:measures?instruction.output.$branch[2].$branch[2]:instruction.output.$branch[2]}),pins.installer);
 assert.equal(digest(rules[helper]),helperPin);
 const gate={service:helper,kinds:'vvv',action:'return',context:[],dependencies:[...installer.dependencies],layouts:[helperPin]};
 installer.dependencies.push(helper);
 assert.deepEqual(kernel.functions[804],{type:0,derive:'projection',...gate});
 ports['extension:'+helper]=gate;
 for(const [n,intent] of edits.entries()){
   const port=ports['compiler:'+intent.source];
   // The legacy split moved record members into a helper. Restore the original
   // record, check its independently pinned port digest, then derive both
   // definitions in the forward direction and compare them below.
   const current=rules[intent.source];
   const original=originals===undefined?{...current,output:{
     ...current.output.$let[1],...rules['compiler.record.'+intent.name].output
   }}:originals[intent.source];
   assert.deepEqual(port.layouts,[digest(original)]);
   assert.deepEqual(port.dependencies,[]);assert.deepEqual(port.context,[]);
   const {definition,caller,service}=derive(original,intent);
   assert.deepEqual(rules[service],definition);assert.deepEqual(rules[intent.source],caller);
   const next={service,kinds:port.kinds,action:'return',context:[],dependencies:[],layouts:[digest(definition)]};
   assert.deepEqual(kernel.functions[805+n],{type:kernel.functions.find(f=>f.service===intent.source).type,derive:'projection',...next});
   ports['extension:'+service]=next;
   port.dependencies=[service];port.layouts=[digest(caller)];
 }
}
export function factorMutation([mode,target,key]){
 if(mode==='append'&&key?.$input==='port'){assert.deepEqual(target,input('links'));return true}
 if(mode==='append'&&key?.$input==='service'){assert.deepEqual(target,{$get:[input('entry'),'dependencies']});return true}
 if(mode!=='put')return false;
 if(key?.$input==='service'){assert.deepEqual(target,input('symbols'));return true}
 if(['$input','$get','$let','$project'].includes(key)){assert.deepEqual(target,{});return true}
 if(key==='output'||(key==='layouts'&&target.$input==='entry')){
   assert.deepEqual(target,input(key==='output'?'rule':'entry'));return true
 }
 return false;
}
