import {detach} from './bindings.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
export function hostDriver(input){
 const adapter=['directory','issuer','consent','anchor','interop'].map(name=>fs.readFileSync('src/'+name+'.js','utf8')).join('\n');
 const change=(from,to)=>{
   assert.equal(input.split(from).length,2,from);
   input=input.replace(from,()=>to);
 };
 // The sequence slice port preserves its input type. Byte slices must never
 // re-encode partial UTF-8 sequences through a JavaScript string.
 change('str_slice: (a, s, e) => alloc(String(get(a) ?? "").slice(s, e)),',
   'str_slice: (a, s, e) => { const value=get(a); return alloc((value instanceof Uint8Array ? value : String(value ?? "")).slice(s,e)); },');
 change('async function execEffect(eff, cidPath, kernelOrAssets = null) {',
   adapter+'\nasync function execEffect(eff, cidPath, kernelOrAssets = null, authorization = null) {');
 change('map(o => execEffect(o, cidPath, kernelOrAssets))','map(o => execEffect(o, cidPath, kernelOrAssets, authorization))');
 change('return {ok: await verifyEd25519(eff.publicKeyRaw, eff.signatureBase64, msg, Boolean(eff.urlSafeSig))};',
   `const ok=await verifyEd25519(eff.publicKeyRaw,eff.signatureBase64,msg,Boolean(eff.urlSafeSig));
      if(ok&&eff.text?.startsWith('uor_cap1.'))return {ok:await acceptsGrantee(eff,kernelOrAssets,cidPath,authorization)};
      return {ok};`);
 for(const method of ['fetch_cid','fetch_ipns']){
   const match='if (eff.op === "'+method+'") {';
   change(match,match+'\n    if (eff.path===PRIVATE_DIRECTORY.path||eff.path===PRIVATE_DIRECTORY.path.slice(1)) return directoryEffect(kernelOrAssets);');
 }
 change('const resObj = await execEffect(eff, cidPath, kernel || null);',`let resObj;
    try { resObj=await execEffect(eff,cidPath,kernel||null,hdrObj.authorization); }
    catch(error) {
      if(!(error instanceof DirectoryUnavailable))throw error;
      return new Response(JSON.stringify({error:'PUBLISHER_DIRECTORY_UNAVAILABLE'}),{
        status:503,headers:{'cache-control':'no-store','content-type':'application/json'}
      });
    }`);
 change('async fetch(request) {','async fetch(request, env) {');
 change('return await runKernelRequest(kernel, cidForKernel, request, url);',
   'return await runKernelRequest({...kernel,publisherDirectory:env?.[PRIVATE_DIRECTORY.binding],issuerBinding:env?.[ISSUER.binding],identityPeer:env?.[INTEROP.binding]}, cidForKernel, request, url);');
 // Never fall through to static CID or chunk resolution for this route, even
 // when a kernel cannot be obtained.
 change('const diag = [];\n    if (method === "GET" || method === "HEAD") {',
   `if (url.pathname===PRIVATE_DIRECTORY.path) return new Response(null,{status:503,headers:{'cache-control':'no-store'}});
    const diag = [];
    if (method === "GET" || method === "HEAD") {`);
 const request='async function runKernelRequest(kernel, cidPath, request, url) {';
 change('  let effH = exp.edge_init(hostEnv.alloc(reqObj));',`  const session=(receipt,prior)=>hostEnv.get(exp.oauth_session(hostEnv.alloc(receipt),hostEnv.alloc(prior)));
  const permits=(scope,rpc)=>hostEnv.get(exp.oauth_permits(hostEnv.alloc(scope),hostEnv.alloc(rpc)));
  const grant=await openGrant(kernel,session,reqObj,permits);
  if(grant instanceof Response)return grant;
  if(!internal){
    const response=await runWorkspaceFlow(kernel,cidPath,url,reqObj,hostEnv,exp);
    if(response)return response;
  }
  if(grant?.header)reqObj.headers.authorization=grant.header;
  let effH = exp.edge_init(hostEnv.alloc(reqObj));`);
 change(request,fs.readFileSync('src/preview.js','utf8')+'\n'+['transition-runtime','boot-machine','workflow'].map(name=>fs.readFileSync('src/'+name+'.js','utf8')).join('\n')+'\n'+request.replace('url)', 'url,internal=false)')+
   "\n  if(url.pathname==='/'&&url.searchParams.has('candidate'))return serveGraphPreview(kernel,cidPath,url,request.method);");
 change("if (url.pathname===PRIVATE_DIRECTORY.path) return new Response",
   "if (url.pathname===PRIVATE_DIRECTORY.path||(url.pathname==='/'&&url.searchParams.has('candidate'))) return new Response");
 change('  hostEnv.attach(inst);\n  /** @type {Record<string, string>} */ const hdrObj',`  hostEnv.attach(inst);
  if(!internal){
    if(url.pathname===INTEROP.route)return projectionRequest(kernel,cidPath,request,url);
    const claims=(grant,directory)=>hostEnv.get(inst.exports.identity_claims(hostEnv.alloc(grant),hostEnv.alloc(directory)));
    const response=await identityRequest(kernel,request,url,claims);
    if(response)return response;
  }
  /** @type {Record<string, string>} */ const hdrObj`);
 change('if (eff.op === "respond") {','if (eff.op === "consent") return renderConsent(eff);\n    if(grant?.use&&eff.op==="respond"&&eff.status===200)return finishGrant(kernel,session,grant,eff);\n    if (eff.op === "respond") {');
 change('    const eff = hostEnv.get(effH);',`    let eff = hostEnv.get(effH);
    const finalize=(payload,pair)=>hostEnv.get(exp.draft_entry(hostEnv.alloc(payload),hostEnv.alloc(pair)));
    if(eff?.op==='draft_anchor')eff=await signDraftContent(eff,finalize);
    else if(eff?.op==='batch'&&eff.ops?.[0]?.op==='draft_anchor'){
      const signed=await signDraftContent(eff.ops[0],finalize);
      eff={...eff,ops:[signed,...eff.ops.slice(1)]};
    }`);
 input=detach(input,['issuerTime','issuerEncode','issuerFailure']);
 change('const oidcHeader=', '@prism:issuerBindings@const oidcHeader=');
 const parts=input.split('__DIRECTORY_MODEL__');
 assert.equal(parts.length,2);
 const next=parts[1].split('__ISSUER_MODEL__');
 assert.equal(next.length,2);
 const end=next[1].split('__INTEROP_MODEL__');
 assert.equal(end.length,2);
 return [parts[0],next[0],...end];
}
