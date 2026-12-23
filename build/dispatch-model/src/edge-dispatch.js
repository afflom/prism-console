// These functions apply runtime.edgeDispatch. The rows say in which order a
// request is offered to the handlers, which effects a replay may run, what a
// refusal says and how the preview and the worker's own answers look.
function dispatchFits(row,url,facts){
  return (!row.path||row.path===url.pathname)&&(!row.query||url.searchParams.has(row.query))&&
    Object.entries(row.when??{}).every(([name,value])=>facts[name]===value);
}
function publicHost(hostname){
  return edgeDispatch.hosts.find(row=>hostname.endsWith(row.suffix))?.host??hostname;
}
function spelledWith(rule,value){
  return typeof value==='string'&&value.length===rule.length&&[...value].every(character=>rule.characters.includes(character));
}
async function serveGraphPreview(bundle,cidPath,url,method){
  const policy=edgeDisplay.preview,rules=edgeDispatch.preview,headers={...policy.headers};
  const reject=status=>new Response(null,{status,headers});
  const ids=url.searchParams.getAll(policy.parameter);
  if(!previewMethod(method))return reject(policy.status.method);
  if(ids.length!==1||!spelledWith(rules.candidate,ids[0]))return reject(policy.status.candidate);
  try{
    const query=new URL(rules.path,url);
    const response=await runKernelRequest(bundle,cidPath,new Request(query,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:rules.query})}),query);
    if(!response.ok)return reject(policy.status.unavailable);
    const rows=(await response.json()).data;
    if(!rows?.workspace||!Array.isArray(rows.releaseProposals))return reject(policy.status.unavailable);
    const env=createHostEnv();
    const runtime=await instantiateKernel(bundle.compiled,env.imports);
    env.attach(runtime);
    const view=env.get(runtime.exports.workspace_preview(env.alloc(ids[0]),env.alloc(rows)));
    if(!view)return reject(policy.status.absent);
    if(view.candidateUuid!==ids[0]||!spelledWith(rules.revision,view.revision))return reject(policy.status.unavailable);
    const shell=bundle.assets?.get(policy.shell);
    if(!shell)return reject(policy.status.unavailable);
    const html=new TextDecoder('utf-8',{fatal:true}).decode(shell.body);
    if(!html.includes(rules.before))return reject(policy.status.unavailable);
    const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const facts={...view,json:JSON.stringify(view,null,2)};
    let details='';
    for(const part of rules.panel){
      const text=typeof part==='string'?part:escape(facts[part.value]);
      details+=part.quoted?text.replaceAll('"','&quot;'):text;
    }
    headers[policy.revision]=view.revision;
    headers[policy.uuid]=ids[0];
    return new Response(method==='HEAD'?null:html.replace(rules.before,()=>rules.before+details),{headers});
  }catch{return reject(policy.status.unavailable)}
}
async function replayEffect(state,effect){
  const row=Object.hasOwn(edgeDispatch.replay.effects,effect.op)?edgeDispatch.replay.effects[effect.op]:{};
  if(row.each)return {results:await Promise.all(effect[row.each].map(item=>replayEffect(state,row.as?{op:row.op,[row.as]:item}:item)))};
  if(row.answer)return structuredClone(row.answer);
  if(row.run==='asset'){
    const asset=state.assets.get(effect.path);
    if(!asset)throw Error('Unbound local read');
    return {ok:true,status:200,headers:{'content-type':asset.contentType},bodyText:TD.decode(asset.body),bodyBase64:bytesToB64(asset.body)};
  }
  if(row.run==='host')return execEffect(effect,null);
  if(row.run==='record'&&effect.method===row.method&&row.ledger.some(name=>releaseModel.ledger.origin+releaseModel.ledger[name]===effect.url)){
    const key=JSON.stringify(effect);
    if(state.record){
      const item={key};
      state.tape.push(item);
      const value=await execEffect(effect,null);
      if(!value.ok)throw Error('Unavailable reference');
      item.value=structuredClone(value);
      if(state.known)state.known.set(key,item.value);
      return value;
    }
    if(state.known){
      if(!state.known.has(key))throw Error('Testnet needs an unavailable publisher input');
      return structuredClone(state.known.get(key));
    }
    const item=state.tape.shift();
    if(!item||item.key!==key)throw Error('Changed external read');
    return item.value;
  }
  throw Error('Effect not permitted in replay');
}
async function replayCall(module,params,state){
  const env=createHostEnv(),instance=await instantiateKernel(module,env.imports),protocol=workspaceProtocol,{origin,headers}=edgeDispatch.replay;
  env.attach(instance);
  const api=instance.exports;
  let handle=api.edge_init(env.alloc({method:protocol.method,origin,pathname:protocol.endpoint,search:'',query:{},headers,bodyText:JSON.stringify({jsonrpc:protocol.version,id:1,method:protocol.call,params})}));
  for(let step=0;step<MAX_EFFECT_STEPS;step++){
    env.attach(instance);
    const effect=env.get(handle);
    if(effect.op==='respond'){
      const reply=JSON.parse(effect.body);
      if(effect.status!==200||reply.id!==1||reply.jsonrpc!==protocol.version||reply.error||reply.result?.isError||!reply.result?.structuredContent)throw Error('Incomplete replay');
      return reply.result.structuredContent;
    }
    handle=api.edge_step(env.alloc(await replayEffect(state,effect)));
  }
  throw Error('Replay exceeded step limit');
}
async function compareIsolated(running,saved,calls,isolated=false){
  const {bundle}=saved;
  const hash=bytes=>'blake3:'+blake3Hex(bytes);
  const bytes=b64ToBytes(bundle.wasmBase64);
  if(saved.generated!==true||saved.releaseReady!==false||hash(TE.encode(JSON.stringify(bundle)))!==saved.bundleBlake3||
    await sha256Hex(bytes)!==saved.kernel.sha256||hash(bytes)!==saved.kernel.blake3||
    bundle.manifest.sha256!==saved.kernel.sha256||bundle.manifest.sourceBlake3!==saved.sourceBlake3)throw Error('Changed revision');
  const module=running.compiled.parsed?{parsed:parseWasmPortable(bytes)}:await compileKernel(bytes);
  const assets=new Map();
  for(const [path,asset] of Object.entries(bundle.assets)){
    const body=asset.bodyText===undefined?b64ToBytes(asset.bodyBase64):TE.encode(asset.bodyText);
    if(hash(body)!==saved.outputs[path])throw Error('Changed revision asset');
    assets.set(path,{body,contentType:asset.contentType});
  }
  if(assets.size!==Object.keys(saved.outputs).length)throw Error('Missing revision asset');
  const results={},known=isolated?new Map():null;
  let begun=false;
  for(const [label,params] of Object.entries(calls)){
    const tape=[];
    if(known){
      if(!begun){await replayCall(running.compiled,edgeDispatch.replay.first,{tape,known,record:true,assets:running.assets});begun=true;}
      results[label]={candidate:await replayCall(module,params,{tape,known,assets})};
      continue;
    }
    const reference=await replayCall(running.compiled,params,{tape,known,record:true,assets});
    const candidate=await replayCall(module,params,{tape,known,assets});
    if(tape.length)throw Error('External reads omitted');
    results[label]={reference,candidate};
  }
  return results;
}
async function runWorkspaceFlow(bundle,cidPath,url,request,env,exports){
  const rules=workspaceProtocol,{draftKey:keyed,alone,headers:answered,notification,refusals}=edgeDispatch.flow;
  if(request.method!==rules.method||request.pathname!==rules.endpoint||!exports.workspace_dispatch)return null;
  let rpc,input;
  try{
    rpc=JSON.parse(request.bodyText);
    if(rpc?.jsonrpc!==rules.version||rpc.method!==rules.call||!rpc.params)return null;
    input=rpc.params.arguments;
    if(typeof input==='string'){try{input=JSON.parse(input)}catch{input=null}}
  }catch{return null}
  if(!input||typeof input!=='object'||Array.isArray(input)){
    if(!rules.defaults.includes(rpc.params.name))return null;
    input={};
  }
  const {name}=rpc.params;
  const fields={...input},draftKey=fields[keyed.field];
  delete fields[keyed.field];
  const authorization=request.headers.authorization,key=request.headers[keyed.header]??draftKey;
  const answer=(data,isError=false)=>{
    const result={structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]};
    if(isError)result.isError=true;
    return new Response(JSON.stringify({jsonrpc:rules.version,id:rpc.id,result}),{headers:answered});
  };
  const fail=code=>answer({code},true);
  const draft=rules.draft;
  const validKey=k=>typeof k==='string'&&/^[A-Za-z0-9_-]{43}$/.test(k)&&bytesToB64(b64ToBytes(k,true),true)===k;
  if(name===draft&&draftWrite(fields.action)&&
    (key!==undefined&&!validKey(key)||draftKey!==undefined&&draftKey!==key))return fail(refusals.key);
  const call={name,arguments:fields};
  const given=env.alloc(structuredClone(call));
  let state={phase:'start'},reply,retained,writes=0;
  for(let step=0;step<rules.steps;step++){
    const plan=env.get(exports.workspace_dispatch(given,env.alloc(structuredClone({state,reply}))));
    if(plan==null&&!step)return null;
    if(!plan||typeof plan!=='object')return fail(refusals.plan);
    if(typeof rpc.id!=='string'&&!Number.isSafeInteger(rpc.id))return new Response(null,{status:notification});
    if(plan.error)return answer({code:plan.error,...(plan.reference?{reference:plan.reference}:{})},true);
    if(plan.result)return answer(plan.result);
    const tool=plan.invoke,params=tool?.arguments;
    if(!params||!plan.state)return fail(refusals.plan);
    if(typeof exports.workspace_permit!=='function')return fail(refusals.channel);
    const permission=env.get(exports.workspace_permit(env.alloc(call),env.alloc({state,reply,plan,step,writes})));
    if(permission?.error)return fail(permission.error);
    const channel=permission?.channel;
    if(typeof channel!=='string'||!Object.hasOwn(rules.channels,channel))return fail(refusals.channel);
    const route=rules.channels[channel];
    if(route.effect==='compare'||route.effect==='execute'){
      try{
        if(route.effect==='execute')reply=await runSavedMachine(bundle,reply,params,route.flow);
        else{reply=await compareIsolated(bundle,permission.useRetained?retained:reply,params,permission.isolated===true||Object.hasOwn(fields,alone));retained=undefined;}
      }catch{return fail(refusals[route.effect])}
      state=structuredClone(plan.state);
      continue;
    }
    const headers={'content-type':'application/json'};
    if(route.effect==='draft'){
      if(name!==draft||tool.name!==draft)return fail(refusals.channel);
      if(!authorization)return fail(refusals.grant);
      if(!validKey(key)||draftKey!==undefined&&draftKey!==key)return fail(refusals.key);
      if(route.write&&writes++)return fail(refusals.write);
      headers.authorization=authorization;
      headers[keyed.header]=key;
    }else if(route.effect==='sameTool'){
      if(tool.name!==name)return fail(refusals.channel);
      if(!authorization&&route.auth)return fail(refusals.grant);
      if(authorization)headers.authorization=authorization;
    }else if(route.effect!=='public')return fail(refusals.channel);
    state=structuredClone(plan.state);
    if(permission.retainReply===true)retained=reply;
    const body=JSON.stringify({jsonrpc:rules.version,method:rules.call,id:rpc.id,params:tool});
    const result=await runKernelRequest(bundle,cidPath,new Request(url,{method:rules.method,headers,body}),url,true);
    if(route.effect==='sameTool'&&!result.ok)return result;
    let payload;
    try{payload=await result.json()}catch{return fail(refusals.call)}
    if(!workspaceEnvelope(payload,rpc))return fail(refusals.call);
    if(payload.error||!result.ok)return fail(workspaceFailure(result.status));
    reply=payload.result?.structuredContent;
    if(route.recover&&fields.action===route.recover&&(payload.result?.isError||!recoveredPrivatePart(reply,fields)))return fail(refusals.recover);
    if(route.write&&!payload.result?.isError&&!committedPrivatePart(reply,params))return fail(refusals.confirm);
    if(payload.result?.isError&&(!route.recover||permission.requireReply===true))return fail(reply?.code||refusals.call);
  }
  return fail(refusals.limit);
}
async function runKernelRequest(bundle,cidPath,request,url,internal=false){
  const method=String(request.method||"GET").toUpperCase(),facts={external:!internal},headers={},query={};
  let env,kernel,exports,call,grant;
  const session=(receipt,prior)=>env.get(exports[edgeCalls.exports.session](env.alloc(receipt),env.alloc(prior)));
  const permits=(scope,rpc)=>env.get(exports[edgeCalls.exports.permits](env.alloc(scope),env.alloc(rpc)));
  const claims=(grant,directory)=>env.get(exports[edgeCalls.exports.claims](env.alloc(grant),env.alloc(directory)));
  const finalize=(payload,pair)=>env.get(exports[edgeCalls.exports.finalize](env.alloc(payload),env.alloc(pair)));
  for(const row of edgeDispatch.request){
    if(!dispatchFits(row,url,facts))continue;
    let answer;
    switch(row.run){
      case 'preview':return serveGraphPreview(bundle,cidPath,url,request.method);
      case 'kernel':
        env=createHostEnv();
        kernel=await instantiateKernel(bundle.compiled,env.imports);
        env.attach(kernel);
        exports=kernel.exports;
        break;
      case 'projection':if(url.pathname===INTEROP.route)return projectionRequest(bundle,cidPath,request,url);break;
      case 'identity':answer=await identityRequest(bundle,request,url,claims);break;
      case 'read':{
        for(const [name,value] of request.headers.entries())headers[name.toLowerCase()]=value;
        for(const [name,value] of url.searchParams.entries())query[name]=value;
        const bodyText=bodylessMethod(method)?"":await request.text().catch(()=>"");
        call={method,origin:"https://"+publicHost(url.hostname),pathname:url.pathname,search:url.search,headers,query,bodyText};
        break;
      }
      case 'grant':
        grant=await openGrant(bundle,session,call,permits);
        if(grant instanceof Response)answer=grant;
        break;
      case 'flow':answer=await runWorkspaceFlow(bundle,cidPath,url,call,env,exports);break;
      default:throw Error('Unknown request step');
    }
    if(answer)return answer;
  }
  if(grant?.header)call.headers.authorization=grant.header;
  let handle=exports.edge_init(env.alloc(call));
  for(let step=0;step<MAX_REQUEST_STEPS;step++){
    env.attach(kernel);
    let effect=env.get(handle);
    if(effect?.op==='draft_anchor')effect=await signDraftContent(effect,finalize);
    else if(effect?.op==='batch'&&effect.ops?.[0]?.op==='draft_anchor'){
      const signed=await signDraftContent(effect.ops[0],finalize);
      effect={...effect,ops:[signed,...effect.ops.slice(1)]};
    }
    if(!effect)throw Error("Null effect from edge kernel");
    if(effect.op==="consent")return renderConsent(effect);
    if(grant?.use&&effect.op==="respond"&&effect.status===200)return finishGrant(bundle,session,grant,effect);
    if(effect.op==="respond")return kernelAnswer(effect,request);
    let result;
    try{result=await execEffect(effect,cidPath,bundle||null,headers.authorization)}catch(error){
      if(!(error instanceof DirectoryUnavailable))throw error;
      const {status,body,headers}=edgeDispatch.unavailable;
      return new Response(JSON.stringify(body),{status,headers});
    }
    handle=exports.edge_step(env.alloc(result));
  }
  throw Error("Effect step limit exceeded");
}
function kernelAnswer(effect,request){
  if(effect.invalidateAllCache)DATA_CACHE.clear();
  if(Array.isArray(effect.invalidateCacheKeys))for(const key of effect.invalidateCacheKeys)DATA_CACHE.delete(key);
  if(effect.invalidateCacheKey)DATA_CACHE.delete(effect.invalidateCacheKey);
  const body=effect.bodyBase64?b64ToBytes(effect.bodyBase64):(effect.body??null),status=effect.status||200,headers=effect.headers||HOST_HDR;
  const type=String(headers["content-type"]||headers["Content-Type"]||"");
  if(!type.includes("text/event-stream")||body==null)return new Response(body,{status,headers});
  const bytes=body instanceof Uint8Array?body:TE.encode(String(body));
  let timer=null;
  const stop=()=>{if(timer!==null){clearInterval(timer);timer=null;}};
  const stream=new ReadableStream({start(ctrl){
    ctrl.enqueue(bytes);
    if(request.signal?.aborted){try{ctrl.close();}catch{}return;}
    timer=setInterval(()=>{try{ctrl.enqueue(TE.encode(": keepalive\n\n"));}catch{stop();}},edgeCalls.streamKeepaliveMs);
    request.signal?.addEventListener?.("abort",()=>{stop();try{ctrl.close();}catch{}},{once:true});
  },cancel(){stop();}});
  return new Response(stream,{status,headers});
}
async function serveEntry(request,env){
  const rules=edgeDispatch.entry,url=new URL(request.url),path=url.pathname,method=String(request.method||"GET").toUpperCase();
  const authority=await resolveDnsAuthority(publicHost(url.hostname)),ipns=authority.ipns,diag=[];
  let cid=null;
  const getCidPath=async()=>(cid??=await resolveIpnsCid(ipns));
  const kernel=await resolveEdgeKernel(ipns,getCidPath,authority),manifest=kernel?.manifest,file=path==="/"?rules.index:path;
  const facts={method,reads:readMethod(method),kernel:!!kernel,page:(request.headers.get("accept")||"").includes(rules.accept)};
  const asset=(kind,hit,extra)=>new Response(kind!=='gateway'&&method==="HEAD"?null:hit.body,{status:hit.status??200,headers:{"content-type":hit.contentType,...(hit.etag?{etag:hit.etag}:{}),...rules.asset,[rules.substrate.header]:rules.substrate[kind],...extra,...(manifest?.staticHeaders||HOST_HDR)}});
  const ledgerTag=()=>sha256Hex(ipns+releaseModel.tags.release);
  const page=async(status,text,extra,shown)=>new Response(renderBootstrapAnchorHtml(ipns,await ledgerTag(),authority.authKeys||[],text,shown),{status,headers:{...rules.page,"content-security-policy":rules.page["content-security-policy"].map(part=>part==='ledger'?releaseModel.ledger.origin:part).join(''),...extra,...HOST_HDR}});
  const diagnostic=()=>`cid=${cid||"none"};kernel=${kernel?"ok":"none"};gw=${diag.length?diag.join(","):"none"}`;
  const json=(status,body,extra)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json",...extra,...HOST_HDR}});
  for(const row of rules.steps){
    if(!dispatchFits(row,url,facts))continue;
    switch(row.run){
      case 'model':
        if(manifest&&(!facts.reads||(manifest.dynamicPaths||[]).includes(path)||(manifest.dynamicPrefixes||[]).some(prefix=>path.startsWith(prefix))||(manifest.previewParam&&url.searchParams.has(manifest.previewParam)))){
          try{
            const found=kernel.assets?.size>0?(cid||""):await getCidPath();
            return await runKernelRequest({...kernel,publisherDirectory:env?.[PRIVATE_DIRECTORY.binding],issuerBinding:env?.[ISSUER.binding],identityPeer:env?.[INTEROP.binding]},found,request,url);
          }catch(error){return json(rules.failed.status,{error:error?.message||String(error)})}
        }
        break;
      case 'recovery':return page(200,`cid=${cid||"lazy"};kernel=${kernel?"ok":"none"};bootstrap=1`,{},manifest);
      case 'directory':if(path!==PRIVATE_DIRECTORY.path)break;
      case 'closed':return new Response(null,rules.closed);
      case 'bundled':{
        const hit=kernel?.assets?.get(file);
        if(hit)return asset('bundled',{body:hit.body,contentType:hit.contentType});
        break;
      }
      case 'chunks':{
        const spec=kernel?.chunkManifest?.get(file);
        let hit=null;
        if(spec)try{hit=await resolveChunkedAsset(spec,kernel.trustedKeys||new Set())}catch{}
        if(hit)return asset('chunks',{body:hit.body,contentType:hit.contentType});
        break;
      }
      case 'gateway':{
        const hit=await fetchImmutable(await getCidPath(),file,method,diag);
        const kept=rules.kept.find(rule=>(!rule.prefix||file.startsWith(rule.prefix))&&(!rule.suffix||file.endsWith(rule.suffix))&&(!rule.query||url.searchParams.has(rule.query)));
        if(hit)return asset('gateway',hit,kept?{"cache-control":kept.value}:{});
        break;
      }
      case 'offline':return page(rules.offline.status,diagnostic(),{[rules.diagnostic]:diagnostic()});
      case 'unanchored':return json(rules.unanchored.status,{error:rules.unanchored.error,edgeKernelLedgerTag:await ledgerTag(),ipns},{[rules.diagnostic]:diagnostic()});
      case 'missing':return json(rules.missing.status,{error:rules.missing.error},{[rules.diagnostic]:diagnostic()});
      default:throw Error('Unknown entry step');
    }
  }
}
export default{fetch:serveEntry};
