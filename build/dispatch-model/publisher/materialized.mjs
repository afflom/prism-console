// Inlined into the package by package-slot.mjs. The signed Testnet
// selection is checked by the outer gateway before every dispatch.
export async function openMaterialized(image,edge,imageSha256,binding){
 const source=edge+'\nexport {runKernelRequest,compileKernel,decodeKernelBundle,workspaceLedger,PRIVATE_DIRECTORY,ISSUER,INTEROP};';
 const base=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const host=binding?{...base,...base.publisherHost(binding)}:base;
 const decoded=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'publisher');
 if(decoded.chunkManifest.size||Object.keys(image.chunkManifest).length)throw Error('Incomplete local installation');
 const compiled=await host.compileKernel(decoded.wasmBytes);
 const manifest=image.manifest;
 return {async fetch(req,env){
   const url=new URL(req.url);
   if(binding&&(binding.origin!==url.origin||binding.ledgerId!==env.PRISM_LEDGER_ID||
      binding.workspaceLedger!==env.PRISM_WORKSPACE_LEDGER))return new Response(null,{status:403});
   if(url.pathname===host.PRIVATE_DIRECTORY.path||(url.pathname==='/'&&url.searchParams.has('candidate')))
     return new Response(null,{status:503});
   const isolated={workspaceLedger:env.PRISM_WORKSPACE_LEDGER,ledgerId:env.PRISM_LEDGER_ID};
   const probe=await host.workspaceLedger(isolated,'https://ledger.invalid/identity',{});
   if(!probe.ok||(await probe.json()).ledgerSha256!==isolated.ledgerId)return new Response(null,{status:503});
   const dynamic=!['GET','HEAD'].includes(req.method)||manifest.dynamicPaths?.includes(url.pathname)||
     manifest.dynamicPrefixes?.some(prefix=>url.pathname.startsWith(prefix))||
     (manifest.previewParam&&url.searchParams.has(manifest.previewParam));
   if(!dynamic){
     const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
     if(!asset)return new Response(null,{status:404});
     return new Response(req.method==='HEAD'?null:asset.body,{headers:{...manifest.staticHeaders,
       'content-type':asset.contentType,'cache-control':'no-cache','x-prism-installation':imageSha256,'x-prism-ledger':isolated.ledgerId}});
   }
   const reply=await host.runKernelRequest({...decoded,compiled,manifest,...isolated,
     publisherDirectory:env[host.PRIVATE_DIRECTORY.binding],issuerBinding:env[host.ISSUER.binding],
     identityPeer:env[host.INTEROP.binding]},'',req,url);
   const headers=new Headers(reply.headers);
   headers.set('x-prism-installation',imageSha256);
   headers.set('x-prism-ledger',isolated.ledgerId);
   return new Response(reply.body,{status:reply.status,headers});
 }};
}
