// The kernel yields a single tool request or a result. Keep custody material
// outside the projection. Each delegated call gets a fresh kernel instance.
async function runWorkspaceFlow(kernel,cidPath,url,request,env,exports) {
  if(request.method!=='POST'||request.pathname!=='/mcp'||!exports.workspace_dispatch)return null;
  let rpc,args;
  try{
    rpc=JSON.parse(request.bodyText);
    if(rpc?.jsonrpc!=='2.0'||rpc.method!=='tools/call'||!rpc.params)return null;
    args=rpc.params.arguments;
    if(typeof args==='string'){try{args=JSON.parse(args)}catch{args=null}}
  }catch{return null}
  if(!args||typeof args!=='object'||Array.isArray(args)){
    if(rpc.params.name!=='prism_reconcile_patch')return null;
    args={};
  }
  const {name}=rpc.params;
  const {draftKey,...fields}=args;
  const auth=request.headers.authorization,key=request.headers['x-uor-draft-key']??draftKey;
  const answer=(data,isError=false)=>{
    const result={structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]};
    if(isError)result.isError=true;
    return new Response(JSON.stringify({jsonrpc:'2.0',id:rpc.id,result}),{
      headers:{'cache-control':'private, no-store','content-type':'application/json'}
    });
  };
  const fail=code=>answer({code},true);
  const draft='prism_workspace_draft';
  const validKey=k=>typeof k==='string'&&/^[A-Za-z0-9_-]{43}$/.test(k)&&bytesToB64(b64ToBytes(k,true),true)===k;
  if(name===draft&&['put_artifact','put','patch_graph'].includes(fields.action)&&
      (key!==undefined&&!validKey(key)||draftKey!==undefined&&draftKey!==key))return fail('INVALID_DRAFT_KEY');
  // A mutable planner only sees a copy. The independently sealed permit
  // checks its proposed effect against the original request and state.
  const original={name,arguments:fields};
  const params=env.alloc(structuredClone(original));
  let state={phase:'start'},reply,writes=0;
  for(let step=0;step<6;step++){
    const plan=env.get(exports.workspace_dispatch(params,env.alloc(structuredClone({state,reply}))));
    if(plan==null&&!step)return null;
    if(!plan||typeof plan!=='object')return fail('INVALID_WORKSPACE_FLOW');
    if(typeof rpc.id!=='string'&&!Number.isSafeInteger(rpc.id))return new Response(null,{status:202});
    if(plan.error)return answer({code:plan.error,...(plan.reference?{reference:plan.reference}:{})},true);
    if(plan.result)return answer(plan.result);
    const tool=plan.invoke,input=tool?.arguments;
    if(!input||!plan.state)return fail('INVALID_WORKSPACE_FLOW');
    if(typeof exports.workspace_permit!=='function')return fail('WORKSPACE_CALL_DENIED');
    const permission=env.get(exports.workspace_permit(env.alloc(original),env.alloc({state,reply,plan,step,writes})));
    if(permission?.error)return fail(permission.error);
    const channel=permission?.channel;
    if(channel==='machine'||channel==='flow'){
      try{reply=await runSavedMachine(kernel,reply,input,channel==='flow')}
      catch{return fail('REVISION_EXECUTION_MISMATCH')}
      state=structuredClone(plan.state);
      continue;
    }
    const headers={'content-type':'application/json'};
    // Credentials remain in the adapter. No model output can name a header.
    if(channel==='save'||channel==='open'){
      if(name!==draft||tool.name!==draft)return fail('WORKSPACE_CALL_DENIED');
      if(!auth)return fail('AUTHENTICATION_REQUIRED');
      if(!validKey(key)||draftKey!==undefined&&draftKey!==key)return fail('INVALID_DRAFT_KEY');
      if(channel==='save'&&writes++)return fail('WORKSPACE_WRITE_DENIED');
      headers.authorization=auth;
      headers['x-uor-draft-key']=key;
    }else if(channel==='patch'||channel==='inbox'){
      if(tool.name!==name)return fail('WORKSPACE_CALL_DENIED');
      if(!auth&&channel==='inbox')return fail('AUTHENTICATION_REQUIRED');
      if(auth)headers.authorization=auth;
    }else if(channel!=='public')return fail('WORKSPACE_CALL_DENIED');
    state=structuredClone(plan.state);
    const body=JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:rpc.id,params:tool});
    const request=new Request(url,{method:'POST',headers,body});
    const result=await runKernelRequest(kernel,cidPath,request,url,true);
    if((channel==='patch'||channel==='inbox')&&!result.ok)return result;
    let payload;
    try{payload=await result.json()}catch{return fail('WORKSPACE_CALL_FAILED')}
    if(payload.id!==rpc.id||payload.jsonrpc!=='2.0')return fail('WORKSPACE_CALL_FAILED');
    if(payload.error||!result.ok)return fail([401,403].includes(result.status)?'WORKSPACE_ACCESS_DENIED':'WORKSPACE_CALL_FAILED');
    reply=payload.result?.structuredContent;
    if(payload.result?.isError&&channel!=='open')
      return fail(reply?.code||'WORKSPACE_CALL_FAILED');
  }
  return fail('WORKSPACE_FLOW_LIMIT');
}
