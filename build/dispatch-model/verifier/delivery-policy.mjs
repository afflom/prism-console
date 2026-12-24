// Read-only routing preview. The running publisher must independently derive
// observations from authenticated records before any approval or promotion.
// A successful preview carries no authority and is never a receipt.
import {blake3} from '@noble/hashes/blake3';
import {readFileSync} from 'node:fs';
import {deliveryParent} from './delivery-parent.mjs';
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
   governance:[select(policy.protectedModels),protectedServices],
   inventory:Object.keys(services).sort()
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
// The publisher owns the image, transport and evidence resolver. Proposal authors
// supply only their candidate model and requested operations.
export function deliveryPreview(call,parentImage,observe){
 const {source:parent,check,current}=deliveryParent(call,parentImage);
 const a=surfaces(parent);
 const {sha256:kernel,ruleTableKappa}=parentImage.manifest;
 const subject=(candidate,operations)=>'blake3:'+Buffer.from(blake3(Buffer.from(canonical({
   type:'prism.delivery.observation.v1',kernel,ruleTableKappa,policy,candidate,operations
 })))).toString('hex');
 return async function preview(candidate,operations){
  const revision=candidate.parentRevision;
  const version=advance(parent.version,candidate.version);
  if(version==='invalid')return 'hold';
  const b=surfaces(candidate);
  if(!same(a.inventory,b.inventory))return 'hold'; // Unclassified service addition or removal.
  const context={
    version,
    contract:same(a.contract,b.contract)?'unchanged':'changed',
    governance:same(a.governance,b.governance)?'unchanged':'changed',
  };
  if(typeof observe!=='function')return 'hold';
  const id=subject(candidate,operations);
  if(!await check(revision,structuredClone(operations)))return 'hold';
  const observations=await observe(id);
  if(observations?.subject!==id)return 'hold';
  for(const key of ['behavior','delegation','verification','rollout']){
    if(typeof observations?.[key]==='string')context[key]=observations[key];
  }
  const evaluate=async ruleExpr=>{
    const reply=await call({action:'eval_rule',ruleExpr,context});
    if(reply.isError||reply.structuredContent?.compiled!==true||
       typeof reply.structuredContent.admissible!=='boolean')throw Error('No delivery verdict');
    return reply.structuredContent.admissible;
  };
  context.witness='verified';
  context.evidence='current';
  if(!await evaluate(policy.evidenceReview))return 'hold';
  let route='hold';
  for(const rule of policy.maintainerReview)if(await evaluate(rule)){
    route='maintainer-review';
    break;
  }
  if(route==='hold'&&await evaluate(policy.operatorReview))route='operator-review';
  return route!=='hold'&&await current(revision)&&subject(candidate,operations)===id?route:'hold';
 };
}
