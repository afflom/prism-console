// Chromium uses real HTTP requests intercepted by a permission-limited kernel worker.
// No browser Testnet diagnostics or precomputed verdicts are inputs.
import {chromium} from 'playwright';
import {edgeProbe,origin} from '../verifier/transport.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const raw=fs.readFileSync('build/bundle.json'),candidate=JSON.parse(raw);
const bundleSha256=createHash('sha256').update(raw).digest('hex');
const edge=edgeProbe(bundleSha256);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const unexpected=[];
 await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin){unexpected.push(url.origin);return route.abort()}
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Independent admission observer</title>'});
   if(url.pathname==='/artifacts/uorc-rule-table-v1.json'||url.pathname==='/artifacts/console-ui-model.json')
     return route.fulfill({contentType:'application/json',body:candidate.assets[url.pathname].bodyText});
   const response=await edge.fetch(url,{method:req.method(),headers:req.headers(),body:req.postData()??undefined});
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
 });
 await page.goto(origin);
 const observations=await page.evaluate(async()=>{
   const post=v=>({method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(v)});
   let n=0;
   async function rpc(name,args){
     const id=++n;
     const response=await fetch('/mcp',post({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}}));
     const json=await response.json();
     if(!response.ok||json.id!==id||json.result?.isError)throw Error('Failed '+name+' at '+response.status);
     return json.result.structuredContent;
   }
   const rows=[];
   const get=async path=>{const r=await fetch(path);if(!r.ok)throw Error(path);return r.json()};
   const rules=await get('/artifacts/uorc-rule-table-v1.json');
   const ui=await get('/artifacts/console-ui-model.json');
   const ranks=rules.ranks.filter(r=>r.rank>=13&&r.rank<=19).map(r=>[r.rank,r.violationId]);
   rows.push({id:'J-20-admission-stub-and-component-intent',steps:['uorc-rule-table-v1','console-ui-model'],
     evidence:{rules:rules.kappa,ui:ui.modelKappa,ranks,intents:ui.builtInPrisms.map(b=>[b.prism,b.intentContract])}});
   const evaluate=async fields=>{
     const ops=[{op:'upsert_concern',prism:'otel',payload:{id:'graph-probe',pattern:'pat.independent-verifier-evidence-closure',summary:'Check changed data',...fields}}];
     const {data}=await rpc('execute_graphql',{query:'query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',variables:{ops}});
     const {kernelSha256,simdVerified,headRevision,contradictions,admissible}=data.evaluateGraphDelta;
     return {kernelSha256,simdVerified,headRevision,codes:[...new Set(contradictions.map(c=>c.code))],admissible};
   };
   const decisions=[];
   for(const fields of [{},{summary:'This is placeholder-only nonsense.'},{hostSources:'function(){return 1;}'},{}])decisions.push(await evaluate(fields));
   rows.push({id:'J-22-wasm-admission-planted-defect-rejection',steps:['evaluateGraphDelta','uorc-rule-table-v1'],evidence:{rules:rules.kappa,decisions}});
   const auth=await get('/.well-known/oauth-authorization-server');
   const client=await get('/oauth/client-metadata.json');
   const registration=await fetch('/oauth/register',post({}));
   const authorize=await fetch('/oauth/authorize?response_type=code&client_id=https://127.0.0.1/c.json&redirect_uri=https://127.0.0.1/cb&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256');
   const token=await fetch('/oauth/token',post({}));
   const grants=[];
   for(const data of [{},{grant_type:'not_supported',client_id:client.client_id}]){
     const res=await fetch('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data)});
     grants.push([res.status,(await res.json()).error]);
   }
   rows.push({id:'J-23-mcp-oauth-cimd-compliance',steps:['/.well-known/oauth-authorization-server','/oauth/client-metadata.json','/oauth/authorize','/oauth/token'],
    evidence:{auth,client,grants,registration:registration.status,authorization:authorize.status,token:token.status,error:(await token.json()).error,
      rejected:await evaluate({registration_endpoint:'https://prism.uor.foundation/legacy'})}});
   const keyResponse=await fetch('/.well-known/jwks.json');
   const jwks=await keyResponse.json();
   const t=await rpc('prism_verify_testnet',{});
   const g=await rpc('prism_compile',{action:'rebuild_workspace',context:{view:'graph'}});
   const causal=await rpc('prism_verify_causal_state',{proposalUuid:'0'.repeat(80),expectedStatus:'pending',minLogIndex:1});
   rows.push({id:'J-25-self-hosted-mcp-runtime-and-jwks',steps:['/.well-known/jwks.json','/mcp#prism_verify_testnet','/mcp#prism_compile','/mcp#prism_verify_causal_state'],
    evidence:{jwks,etag:keyResponse.headers.get('etag'),ranks:t.ruleTableRankCount,ruleTable:t.ruleTableKappa,
      defects:t.plantedDefectsCaught,total:t.plantedDefectsTotal,source:g.sourceBlake3,causal}});
   return rows;
 });
 assert.deepEqual(unexpected,[]);
 fs.writeFileSync('build/admission-report.json',JSON.stringify({bundleSha256,observations},null,2)+'\n');
 console.log('Independent browser HTTP observations',observations.map(o=>o.id));
}finally{await browser.close();edge.close()}
