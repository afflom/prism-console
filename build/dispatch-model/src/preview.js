// Resolve a graph against the same kernel's public queue. Rendering uses the
// resident shell and escaped data only. Never load code from a proposal.
async function serveGraphPreview(kernel,cidPath,url,method) {
  const headers={'cache-control':'private, no-store','content-type':'text/html; charset=utf-8',
    'referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
  const reject=status=>new Response(null,{status,headers});
  const ids=url.searchParams.getAll('candidate');
  if(method!=='GET'&&method!=='HEAD')return reject(405);
  if(ids.length!==1||!/^[a-f0-9]{80}$/.test(ids[0]))return reject(400);
  try{
    const query=new URL('/graphql',url);
    const response=await runKernelRequest(kernel,cidPath,new Request(query,{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({query:'{ releaseProposals }'})}),query);
    if(!response.ok)return reject(503);
    const rows=(await response.json()).data?.releaseProposals;
    if(!Array.isArray(rows))return reject(503);
    const env=createHostEnv();
    const runtime=await instantiateKernel(kernel.compiled,env.imports);
    env.attach(runtime);
    const view=env.get(runtime.exports.workspace_preview(env.alloc(ids[0]),env.alloc(rows)));
    if(!view)return reject(404);
    if(view.candidateUuid!==ids[0]||!/^[a-f0-9]{64}$/.test(view.revision))return reject(503);
    const shell=kernel.assets?.get('/index.html');
    if(!shell)return reject(503);
    const html=new TextDecoder('utf-8',{fatal:true}).decode(shell.body);
    if(!html.includes('<body>'))return reject(503);
    const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const details='<aside id="graph-preview" aria-label="Graph preview"><details open><summary>'+
      escape(view.heading)+' · <code>'+escape(view.revision)+'</code></summary><p>'+escape(view.notice)+
      '</p><pre>'+escape(JSON.stringify(view,null,2))+'</pre></details></aside>';
    headers['x-uor-candidate-revision']=view.revision;
    headers['x-uor-candidate-uuid']=ids[0];
    return new Response(method==='HEAD'?null:html.replace('<body>',()=>'<body>'+details),{headers});
  }catch{return reject(503)}
}
