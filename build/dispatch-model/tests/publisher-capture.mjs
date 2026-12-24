// Read-only machine steps, using the installed Testnet origin. Never synthesize
// the identity of a response from environment labels in a stored report.
import assert from 'node:assert/strict';
import {publisherLedger,observePublisherLedger} from '../verifier/publisher-ledger.mjs';
const documents=['oauth-authorization-server','openid-configuration','oauth-protected-resource'];
export async function discoveryStep(step,project,get,full=false){
 const values=step==='oauth.metadata'?await project():null;
 const out=[];
 for(const [i,key] of documents.entries()){
   const path=i===1?'/.well-known/'+key:'/'+key+'.json';
   const doc=values?values[key]:await get(path);
   out.push(full?doc:doc[['issuer','token_endpoint','resource'][i]]);
 }
 return out;
}
export async function capturePublisherSteps(installation,send,nextSequence){
 const {origin}=installation;
 const site=new URL(origin);
 assert.ok(origin===site.origin&&site.protocol==='https:'&&site.hostname.replace(/\.$/,'')!=='prism.uor.foundation');
 const ledger=publisherLedger(installation.ledger);
 assert.equal(installation.receiptSha256,ledger.installationSha256);
 let calls;
 async function request(path,tool,args){
   const seq=nextSequence();
   assert.ok(Number.isSafeInteger(seq)&&seq>0);
   const req=new Request(origin+path,{redirect:'error',...(tool?{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:seq,method:'tools/call',params:{name:tool,arguments:args}})}:{})});
   const response=await send(req);
   assert.ok(!response.redirected&&(!response.url||response.url===req.url),'Wrong response URL');
   const endpoint=new URL(response.url||req.url);
   observePublisherLedger(ledger,response.headers);
   if(installation.oauthJwksSha256)assert.equal(response.headers.get('x-prism-installation'),installation.imageSha256,'Foreign installation header');
   assert.equal(response.status,200,path);
   const body=await response.json();
   if(tool){
     assert.equal(body.id,seq);
     assert.ok(body.result?.structuredContent&&!body.result.isError&&!body.error);
   }
   calls.push({seq,kind:tool?'rpc':'get',method:tool?'tools/call':'GET '+path,...(tool?{tool}:{}),
     as:'anonymous',http:response.status,error:false,echo:tool?body.id:null,
     ...(installation.oauthJwksSha256?{imageSha256:response.headers.get('x-prism-installation')}:{}),
     origin:endpoint.origin,ledgerSha256:response.headers.get('x-prism-ledger')});
   return tool?body.result.structuredContent:body;
 }
 const project=()=>request('/mcp','prism_compile',{action:'project_oauth'});
 const get=path=>request(path);
 let split=false;
 const rows=[];
 for(const [id,steps] of [['MJ-19',['oauth.metadata','oauth.documents']],['MJ-20',['keys.project','keys.fetch']],
   ['MJ-48',['standards.verify','standards.inventory']]]){
   const evidence=[];
   for(const step of steps){
     calls=[];
     let value;
     if(id==='MJ-19'){
       value=await discoveryStep(step,project,get,true);
       // Never forward a request to an arbitrary URI returned by discovery.
       const path=value[1].jwks_uri;
       assert.ok(path===origin+'/.well-known/jwks.json'||path===origin+'/oauth/identity/jwks.json');
       const separate=path===origin+'/oauth/identity/jwks.json';
       if(installation.issuerDiscoverySha256!==undefined){
         split=true;
         assert.equal(separate,step==='oauth.documents','Expected separate bound discovery');
       }else if(step==='oauth.metadata')split=separate;
       else assert.equal(separate,split,'Issuer discovery disagrees with projection');
     }else if(id==='MJ-20'){
       if(step==='keys.project')value=(await project()).jwks;
       else{
         const namespace=await get('/.well-known/jwks.json');
         value=split?{namespace,issuer:await get('/oauth/identity/jwks.json')}:namespace;
       }
     }
     else if(step==='standards.verify'){
       const result=await request('/mcp','prism_verify_standards',{});
       value=[result.allPassed,result.contradictions.map(c=>c.code)];
     }else{
       const result=await request('/mcp','prism_compile',{action:'project_context'});
       value=[result.standardCount,result.ranks,result.closureGates];
     }
     evidence.push({step,value,calls});
   }
   rows.push({id,evidence});
 }
 return rows;
}
