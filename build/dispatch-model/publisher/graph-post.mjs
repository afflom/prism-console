// Translate the HTTP envelope only. Keep authorization, draft and capability
// headers intact. The installed kernel owns the GraphQL parser, authority,
// admission and effect handling for both public transports.
export async function graphPost(worker,request,env){
 const refuse=status=>Response.json({error:'Invalid GraphQL transport'},{status,headers:{'cache-control':'no-store'}});
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return refuse(415);
 const input=await request.json().catch(()=>null);
 if(typeof input?.query!=='string'||!input.query.trim()||
   Object.keys(input).some(k=>!['query','variables','operationName'].includes(k))||
   (input.operationName!=null&&typeof input.operationName!=='string'))return refuse(400);
 let variables=input.variables??{};
 if(typeof variables==='string')try{variables=JSON.parse(variables)}catch{return refuse(400)}
 if(!variables||typeof variables!=='object'||Array.isArray(variables))return refuse(400);
 const headers=new Headers(request.headers);
 for(const key of ['content-length','content-encoding','transfer-encoding'])headers.delete(key);
 headers.set('accept','application/json, text/event-stream');
 const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',
   params:{name:'execute_graphql',arguments:{...input,variables}}});
 const response=await worker.fetch(new Request(new URL('/mcp',request.url),{
   method:'POST',headers,body,signal:request.signal,redirect:'error'}),env);
 if(response.status===401)return response;
 const message=await response.json().catch(()=>null);
 if(message?.id!==1||message.jsonrpc!=='2.0')return refuse(502);
 const result=message.error?{error:message.error}:message.result?.structuredContent;
 if(!result||typeof result!=='object')return refuse(502);
 const out=new Headers(response.headers);
 for(const key of ['content-length','content-encoding','transfer-encoding','etag'])out.delete(key);
 out.set('content-type','application/json');
 out.set('cache-control','no-store');
 return Response.json(result,{status:response.status,headers:out});
}
