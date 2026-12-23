async function delegatedQuery(bearer,name,variables={},timeout=accounts.limits.timeoutMs){
const {endpoint,options,scheme,headers,rpc,response:rules}=accounts.transport;
const id=crypto.randomUUID();
const response=await fetch(endpoint,{...options,headers:{authorization:scheme+bearer,...headers},signal:AbortSignal.timeout(timeout),body:JSON.stringify({jsonrpc:rpc.jsonrpc,id,method:rpc.method,params:{name:rpc.tool,arguments:{query:accounts.requests[name],variables}}})});
const reply=await response.json(),{status}=response;
accountStep(rules.envelope,{reply,id});
const content=reply.result?.[rules.payload],data=content?.[rules.data];
accountStep(status===rules.success?rules.accept:rules.reject,{reply,content,data,code:accounts.denials[status]??accounts.denials.other});
return {status,data};
}
