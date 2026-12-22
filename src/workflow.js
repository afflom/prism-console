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
  const params=env.alloc({name,arguments:fields});
  let state={phase:'start'},reply,writes=0;
  for(let step=0;step<6;step++){
    const plan=env.get(exports.workspace_dispatch(params,env.alloc({state,reply})));
    if(plan==null&&!step)return null;
    if(!plan||typeof plan!=='object')return fail('INVALID_WORKSPACE_FLOW');
    if(typeof rpc.id!=='string'&&!Number.isSafeInteger(rpc.id))return new Response(null,{status:202});
    if(plan.error)return answer({code:plan.error,...(plan.reference?{reference:plan.reference}:{})},true);
    if(plan.result)return answer(plan.result);
    const tool=plan.invoke,input=tool?.arguments;
    if(!input||!plan.state)return fail('INVALID_WORKSPACE_FLOW');
    const flow=tool.name==='workspace_flow';
    if(flow||tool.name==='workspace_transition'){
      if(step!==2||name!==draft||fields.action!=='build_revision'||fields.view!==(flow?'flow':'run')||
         state.phase!=='compiled'||plan.state.phase!==(flow?'executedFlow':'executed')||!reply?.bundle||
         reply.baseSource!==fields.expectedSource||typeof fields.reference!=='string'||
         !fields.reference.startsWith('edit-'+reply.checkpointBlake3.slice(7)+'@')||
         !(flow?JSON.stringify(input)===JSON.stringify(fields.flow):
           ['prism','state','event'].every(k=>typeof input[k]==='string'&&input[k]===fields[k])))
        return fail('WORKSPACE_CALL_DENIED');
      try{reply=await runSavedMachine(kernel,reply,input,flow)}
      catch{return fail('REVISION_EXECUTION_MISMATCH')}
      state=plan.state;
      continue;
    }
    const headers={'content-type':'application/json'};
    if(tool.name==='prism_compile'&&input.action==='rebuild_workspace'&&name===draft){
      // Compilation has no access to the owner's credentials.
    }else if(tool.name===draft&&name===draft&&input.path==='/workspace/edit.json'&&
       ['get_artifact','put_artifact'].includes(input.action)&&input.chunkIndex===0&&
       /^edit-[a-f0-9]{64}$/.test(input.draftId)){
      if(!auth)return fail('AUTHENTICATION_REQUIRED');
      if(!validKey(key)||draftKey!==undefined&&draftKey!==key)return fail('INVALID_DRAFT_KEY');
      if(input.action==='put_artifact'&&(fields.action!=='save_revision'||writes++||
         input.visibility!=='private'||input.chunkCount!==1||typeof input.contentText!=='string'||
         input.draftId!=='edit-'+blake3Hex(TE.encode(input.contentText))))return fail('WORKSPACE_WRITE_DENIED');
      if(input.action==='get_artifact'&&!/^[0-9a-f]{64,128}$/.test(input.recordUuid))return fail('INVALID_REVISION_REFERENCE');
      headers.authorization=auth;
      headers['x-uor-draft-key']=key;
    }else if(name==='prism_reconcile_patch'&&tool.name===name&&step===0){
      if(auth)headers.authorization=auth;
    }else if(name==='prism_reconcile_patch'&&tool.name==='execute_graphql'&&step===1&&
        input.query==='query($ops:JSON!,$r:String){evaluateGraphDelta(operations:$ops,expectedRevision:$r)}'){
      // The second check uses the public graph evaluator.
    }else if(name==='prism_agent_message'&&tool.name===name&&input.action==='list'&&fields.action==='inbox'){
      if(!auth)return fail('AUTHENTICATION_REQUIRED');
      headers.authorization=auth;
    }else return fail('WORKSPACE_CALL_DENIED');
    state=plan.state;
    const body=JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:rpc.id,params:tool});
    const request=new Request(url,{method:'POST',headers,body});
    const result=await runKernelRequest(kernel,cidPath,request,url,true);
    if((tool.name==='prism_reconcile_patch'||tool.name==='prism_agent_message')&&!result.ok)return result;
    let payload;
    try{payload=await result.json()}catch{return fail('WORKSPACE_CALL_FAILED')}
    if(payload.id!==rpc.id||payload.jsonrpc!=='2.0')return fail('WORKSPACE_CALL_FAILED');
    if(payload.error||!result.ok)return fail([401,403].includes(result.status)?'WORKSPACE_ACCESS_DENIED':'WORKSPACE_CALL_FAILED');
    reply=payload.result?.structuredContent;
    if(payload.result?.isError&&!(tool.name===draft&&input.action==='get_artifact'))
      return fail(reply?.code||'WORKSPACE_CALL_FAILED');
  }
  return fail('WORKSPACE_FLOW_LIMIT');
}
