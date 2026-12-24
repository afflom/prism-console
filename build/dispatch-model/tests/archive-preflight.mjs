// Anonymous, read-only observations. A matching response cannot prove
// control of routing, continued pinning or approval to sign a kernel head.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {selectServingBytes} from '../verifier/serving-gate.mjs';
import {openCutover} from '../publisher/cutover.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const archive=reconstructParent151();
const archiveSha256=sha(archive);
const {assets}=JSON.parse(archive);
const asset=path=>{
 const a=assets[path];
 return Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8');
};
const expected=JSON.parse(asset('/mcp-manifest.json')).tools.filter(t=>t.minRoleRank<=0);
const shape=tools=>({names:tools.map(t=>t.name),
 actions:tools.find(t=>t.name==='prism_workspace_draft').inputSchema.properties.action.enum});
const origin='https://prism.uor.foundation';
const paths=['/','/mcp-manifest.json','/mcp'];

async function inspect(send){
 const findings=[];
 for(const path of paths){
   const options=path==='/mcp'?{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}:{};
   const request=new Request(origin+path,{...options,redirect:'error',credentials:'omit',cache:'no-store',
     signal:AbortSignal.timeout(90000)});
   const errors=[];
   try{
     const reply=await send(request);
     if(reply.status!==200||reply.redirected)errors.push('status');
     if(reply.headers.get('x-prism-installation')!==archiveSha256)errors.push('installation');
     if(reply.headers.get('cache-control')!=='no-store')errors.push('cache');
     if(path==='/mcp'){
       const rpc=await reply.json();
       if(rpc.jsonrpc!=='2.0'||rpc.id!==1||rpc.error||!isDeepStrictEqual(shape(rpc.result.tools),shape(expected)))errors.push('tools');
     }else if(!Buffer.from(await reply.arrayBuffer()).equals(asset(path==='/'?'/index.html':path)))errors.push('bytes');
   }catch{errors.push('request or decoding')}
   findings.push({path,errors});
 }
 return {archiveSha256,findings,matched:findings.every(f=>!f.errors.length)};
}

const args=process.argv.slice(2);
if(args.length){
 assert.deepEqual(args,['--live']);
 const result=await inspect(fetch);
 console.log(JSON.stringify(result));
 if(!result.matched)process.exitCode=1;
}else{
 const {fixtureDirectory}=await import('./runtime.mjs');
 const policy={route:{mode:'archive',archiveSha256},directory:fixtureDirectory()};
 const worker=openCutover({origin,selectServingBytes,snapshot:()=>({policy,archive})});
 const replies=new Map();
 const clean=await inspect(async request=>{
   assert.equal(request.headers.has('authorization'),false);
   assert.equal(request.redirect,'error');
   if(request.method==='POST')assert.equal((await request.clone().json()).method,'tools/list');
   const response=await worker.fetch(request);
   replies.set(new URL(request.url).pathname,response.clone());
   return response;
 });
 assert.ok(clean.matched,JSON.stringify(clean));
 let refused=0;
 for(const path of paths){
   for(const fault of ['installation','cache','status',path==='/mcp'?'tools':'bytes']){
     const result=await inspect(async request=>{
       const name=new URL(request.url).pathname;
       const response=replies.get(name).clone();
       if(name!==path)return response;
       const headers=new Headers(response.headers);
       if(fault==='installation')headers.delete('x-prism-installation');
       if(fault==='cache')headers.set('cache-control','no-cache');
       let body=await response.text();
       if(fault==='bytes')body+=' ';
       if(fault==='tools'){
         const rpc=JSON.parse(body);
         rpc.result.tools.pop();
         body=JSON.stringify(rpc);
       }
       return new Response(body,{headers,status:fault==='status'?503:200});
     });
     assert.equal(result.matched,false);
     assert.deepEqual(result.findings.filter(f=>f.errors.length),[{path,errors:[fault]}]);
     refused++;
   }
 }
 console.log('Archive entry matched all three routes. Refused',refused,'changes.');
}
