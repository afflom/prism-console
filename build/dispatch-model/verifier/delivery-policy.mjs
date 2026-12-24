// Read-only routing preview. The running publisher must independently derive
// observations from authenticated records before any approval or promotion.
// A successful preview carries no authority and is never a receipt.
import {readFileSync} from 'node:fs';
import {canonical} from './canonical.mjs';

const policy=JSON.parse(readFileSync(new URL('./delivery-policy.json',import.meta.url)));
const same=(a,b)=>canonical(a)===canonical(b);
function surfaces(source){
 const select=paths=>paths.map(path=>{
   const value=structuredClone(source.models[path]);
   if(!value || typeof value!=='object')throw Error('Missing model '+path);
   // Ignore only declared release stamps, and only when they agree with the image.
   for(const field of policy.releaseMetadata[path]??[]){
     const keys=field.split('.');
     const last=keys.pop(),object=keys.reduce((v,k)=>v?.[k],value);
     if(object?.[last]!==source.version)throw Error('Inconsistent release stamp '+path+' '+field);
     delete object[last];
   }
   return value;
 });
 const {services,workspaceProtocol}=source.runtime;
 const {machineContracts,contextSchema}=source.graph;
 if(!services['access.operatorPatch']||!workspaceProtocol||!machineContracts||!contextSchema)
   throw Error('Incomplete workspace contract');
 const protectedServices=Object.fromEntries(Object.entries(services).filter(([name])=>
   policy.protectedServices.includes(name.split('.')[0])));
 return {
   contract:[select(policy.featureModels),machineContracts,contextSchema,workspaceProtocol],
   governance:[select(policy.protectedModels),protectedServices]
 };
}
function advance(parent,target){
 const parse=value=>typeof value==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)
   ?value.split('.').map(BigInt):null;
 const before=parse(parent),after=parse(target);
 if(before&&after){
   for(const [i,label] of ['major','minor','patch'].entries()){
     if(before[i]!==after[i])return after[i]>before[i]?label:'invalid';
   }
 }
 return 'invalid';
}
export async function previewDelivery(call,suite,parent,candidate,operations,report,observations){
 const version=advance(parent.version,candidate.version);
 if(version==='invalid')return 'hold';
 const a=surfaces(parent),b=surfaces(candidate);
 const context={
   version,
   contract:same(a.contract,b.contract)?'unchanged':'changed',
   governance:same(a.governance,b.governance)?'unchanged':'changed',
   witness:suite.review(operations,report).accepted?'verified':'invalid'
 };
 for(const key of ['behavior','delegation','evidence','verification','rollout']){
   if(typeof observations?.[key]==='string')context[key]=observations[key];
 }
 const evaluate=async ruleExpr=>{
   const reply=await call({action:'eval_rule',ruleExpr,context});
   if(reply.isError||reply.structuredContent?.compiled!==true||
      typeof reply.structuredContent.admissible!=='boolean')throw Error('No delivery verdict');
   return reply.structuredContent.admissible;
 };
 if(!await evaluate(policy.evidenceReview))return 'hold';
 for(const rule of policy.maintainerReview)if(await evaluate(rule))return 'maintainer-review';
 return await evaluate(policy.operatorReview)?'operator-review':'hold';
}
