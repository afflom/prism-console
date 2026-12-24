import assert from 'node:assert/strict';
import {controllerProjection} from './controller-projection.mjs';
const input=$input=>({$input});
const get=(obj,...keys)=>({$get:[obj,...keys]});
const at=(obj,i)=>({$item:[obj,i]});
const marker='@prism:handlePolicy@';
// Read the diagnostic branches already used by account.handle. Keep
// these expressions in the installed compiler so rebuilds use the model.
function handleProjection(){
 const service=key=>get(input('ui'),'handlePolicy',key);
 const rules=['length','start','end','symbol','pair','reserved'];
 const bindings=rules.map((key,i)=>['handle_'+key,get(i?at(input('handle_'+rules[i-1]),2):service('account.handle'),'$branch')]);
 const condition=name=>at(input('handle_'+name),0);
 const length=get(condition('length'),'$not','$all');
 return [...bindings,['handleRules',{
   min:at(get(at(length,1),'$atLeast'),1),max:at(get(at(length,2),'$atLeast'),0),
   initial:at(get(condition('start'),'$not','$contains'),0),
   suffix:at(get(condition('end'),'$equal'),1),
   alphabet:get(service('syntax.handleCharacters'),'classes','allowed'),
   pair:at(get(condition('pair'),'$contains'),1),
   reserved:at(get(condition('reserved'),'$project'),1),
   messages:get(input('ui'),'handlePolicy','messages')
 }]];
}
export function installHandleBrowser(source,lib,host){
 const {change,insert}=controllerProjection(source,lib,host);
 change('compiler.assetDocuments',output=>insert(output,x=>{
   if(!x.formSelection||!x.partitionPlan||!x.identityPolicy)return false;
   const service=name=>get(input('root'),'runtime','services',name,'output');
   x.handlePolicy={'account.handle':service('account.handle'),'syntax.handleCharacters':service('syntax.handleCharacters'),
     messages:get(input('root'),'runtime','diagnostics','handle','messages')};
   return true;
 }));
 change('compiler.controller',output=>insert(output.value,x=>{
   const branch=x.$branch;
   if(branch?.[0]?.$equal?.[1]!=='@prism:identityPolicy@')return false;
   output.bindings.push(...handleProjection());
   branch[2]={$branch:[{$equal:[input('piece'),marker]},{$json:input('handleRules')},branch[2]]};
   return true;
 }));
 const parts=lib.drivers.controller;
 const i=parts.findIndex(x=>typeof x==='string'&&x.includes('function isValidHandleLocal('));
 assert.ok(i>=0&&!parts.includes(marker));
 const code=parts[i],start=code.indexOf('function isValidHandleLocal('),stop=code.indexOf('function renderAccountProgress()',start);
 assert.ok(stop>start);
 const body=`;function isValidHandleLocal(value){
 const handle=normalizeHandleLocal(value),p=handlePolicy;
 let reason=handle.length<p.min||handle.length>p.max?'length':!p.initial.includes(handle[0])?'start':handle.endsWith(p.suffix)?'end':'';
 if(!reason){
   for(const ch of handle.split(p.pair,1)[0])if(!p.alphabet.includes(ch)){reason='symbol';break}
   if(!reason)reason=handle.includes(p.pair)?'pair':p.reserved.includes(handle)?'reserved':'';
 }
 return {handle,ok:!reason,reason:reason?p.messages[reason]:''};
}`;
 const anchor="const a=d?.checkHandleAvailability;";
 const rest=code.slice(stop);
 assert.equal(rest.split(anchor).length,2);
 const bound=rest.replace(anchor,anchor+`if(a?.available!==false&&!(a?.available===true&&a.valid===true&&a.handle===v.handle&&a.canonicalUri==='uor://'+v.handle))throw Error('Invalid availability response');`);
 parts.splice(i,1,code.slice(0,start)+'const handlePolicy=',marker,body+bound);
}
