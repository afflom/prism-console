// Offline observer for the proposed Prism model. This module has no write
// authority. Observations come from verified records, never from the applicant.
import {readFileSync} from 'node:fs';

const model=JSON.parse(readFileSync(new URL('../models/membership-policy.json',import.meta.url)));
export function membershipOperations({subject,publicKeyRaw,role}){
 return model.scope.map(resourceUri=>{
   const args={subject,publicKeyRaw,role,resourceUri};
   return Object.fromEntries(Object.entries(model.binding).map(([field,pattern])=>
     [field,pattern.replace(/\{(\w+)\}/g,(_,key)=>args[key])]));
 });
}

export async function evaluateMembership(call,action,observations){
 if(!Object.hasOwn(model.transitions,action))return false;
 for(const names of model.transitions[action]){
   const ruleExpr={op:'compose',steps:names.map(name=>model.guards[name])};
   const result=await call({action:'eval_rule',ruleExpr,context:observations});
   const verdict=result?.structuredContent;
   if(result?.isError||verdict?.compiled!==true||typeof verdict.admissible!=='boolean')
     throw Error('No Prism membership verdict');
   if(verdict.admissible)return true;
 }
 return false;
}

// Both views reuse labels, scope and field choices. Presentation is never evidence.
export function membershipViews(){
 const actions=Object.entries(model.actions).map(([id,action])=>({id,...action}));
 return structuredClone({
   machine:{publisher:model.publisher,scope:model.scope,actions,
     schema:{type:'object',properties:model.fields,required:Object.keys(model.fields),additionalProperties:false}},
   graphical:{title:model.publisher,scope:model.scope,controls:Object.entries(model.fields)
     .map(([id,field])=>({id,...field})),buttons:actions}
 });
}
