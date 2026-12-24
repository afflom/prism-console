export function verifyEmissionBeforeRender(payload){return checkGraphValue('origin',payload)}
function graphValue(value,path){
 for(const key of path.split('.'))value=value?.[key];
 return value;
}
function checkGraphValue(name,value){
 const rule=config.surfaceClient.checks[name];
 for(const [path,expected] of rule.equals??[])if(graphValue(value,path)!==expected)throw Error(rule.error);
 for(const path of rule.required)if(!graphValue(value,path))throw Error(rule.error);
 return true;
}
async function invokeGraphPlan(name,input={}){
 const plan=config.surfaceClient[name],values=Object.create(null);
 values.input=input;
 for(const key of Object.keys(plan.defaults??{}))if(input[key]===undefined)input[key]=plan.defaults[key];
 for(const step of plan.steps){
  const variables=Object.create(null);
  for(const [key,path] of Object.entries(step.variables??{}))variables[key]=graphValue(values,path);
  const data=await gql(step.query,variables);
  const value=data&&data[step.field];
  if(step.check)checkGraphValue(step.check,value);
  values[step.save]=value;
 }
 return values[plan.result];
}
export async function emitSurfaceViaGraphQL(route,accept){return invokeGraphPlan('emit',{route,accept})}
export async function getFlowControlModel(){return invokeGraphPlan('policy')}
export async function createFlowRun(flowId,steps,initialCredits){return invokeGraphPlan('create',{flowId,steps,initialCredits})}
export async function advanceFlowRun(flowId,event,flowState){return invokeGraphPlan('advance',{flowId,event,flowState})}
window.uorEmissionClient={emitSurfaceViaGraphQL,verifyEmissionBeforeRender};
window.uorFlowClient={getFlowControlModel,createFlowRun,advanceFlowRun};
