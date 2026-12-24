// Run while the isolated grant is active. No credential or account values go
// into the evidence store. The unrelated namespace and inbox are fixtures.
import {memberTransport} from './installed-browser.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';

export async function slotIsolation({origin,installation,gateway,subject,bundleBytes,store,engine,authorize,granted,privateValues}){
 const transport=memberTransport({origin,installation,gateway});
 const spec=journeySpec(bundleBytes,'J-26-zero-trust-user-isolation-and-threat-model');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   assert.equal(engine,'Chromium '+browser.version());
   const inspect=async()=>{
     const rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
     const ctx=await browser.newContext({serviceWorkers:'block'});
     try{
       const page=await ctx.newPage();
       if(gateway)await page.route('**/*',transport.route);
       await rec.attachPage(page,origin);
       await page.goto(origin+'/#account');
       await page.locator('#prism-viewport-account').waitFor();
       await rec.observeView(page,origin,'#account');
       const inbox={method:'resources/read',params:{uri:'uor://unrelated/agents/helper/inbox'}};
       const gql=(query,variables={})=>({method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}});
       const anonymous=await page.evaluate(async requests=>{
         const statuses=[];
         for(const rpc of requests){
           const r=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json'},
             body:JSON.stringify({jsonrpc:'2.0',id:26,...rpc})});
           await r.arrayBuffer();
           statuses.push(r.status);
         }
         return statuses;
       },[gql('{ userAgents }'),gql('{ roleBindings }'),inbox]);
       assert.deepEqual(anonymous,[401,401,401]);
       // Successful owner read before and after distinguishes scope refusal
       // from an expired or missing grant.
       await granted(page,rec,true);
       const cross=[];
       for(const rpc of [gql('query($ns:String!){namespacePrisms(namespace:$ns)}',{ns:'uor://unrelated'}),inbox]){
         const response=await transport.post(page,{headers:{authorization:authorize()},
           data:{jsonrpc:'2.0',id:26,...rpc},maxRedirects:0});
         rec.observeHeaders(new Headers(response.headers()));
         cross.push(response.status());
       }
       assert.deepEqual(cross,[403,403]);
       await granted(page,rec,true);
       const routes=[];
       for(const path of ['/proposals.json','/mcp-snapshot.json']){
         const {status,text}=await page.evaluate(async path=>{
           const r=await fetch(path,{cache:'no-store'});
           return {status:r.status,text:await r.text()};
         },path);
         assert.ok(privateValues.every(v=>v&&!text.includes(v)),'Private fixture field on public route');
         routes.push({path,status,disclosed:0});
       }
       assert.deepEqual(routes.map(r=>r.status),[401,200]);
       const response=await transport.post(page,{data:{jsonrpc:'2.0',id:26,method:'tools/call',
         params:{name:'prism_compile',arguments:{action:'rebuild_workspace',context:{view:'bundle'}}}},
         maxRedirects:0,timeout:120000});
       rec.observeHeaders(new Headers(response.headers()));
       assert.equal(response.status(),200);
       const bundle=(await response.json()).result.structuredContent.bundle;
       const bytes=Buffer.from(JSON.stringify(bundle));
       assert.equal(sha(bytes),subject.imageSha256);
       assert.ok(privateValues.every(v=>!bytes.includes(v)),'Private fixture field in anonymous rebuild');
       const model=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
       for(const obj of [bundle.assets,model.models,bundle.chunkManifest])assert.ok(!Object.hasOwn(obj,'/proposals.json'));
       assert.ok(!JSON.stringify(model).includes('"issuedCertificates":'));
       await rec.flush();
       return {rec,observed:{anonymous,cross,routes,rebuilt:sha(bytes),identityLinks:0,inModel:0}};
     }finally{await ctx.close()}
   };
   const first=await inspect(),second=await inspect();
   assert.deepEqual(first.observed,second.observed);
   const result=sealJourneyObservation({store,subject,spec,sessionRec:first.rec,readbackRec:second.rec,observed:first.observed});
   console.log(spec.id,'verified anonymous and cross-owner refusals');
   return result.row;
 }finally{await browser.close()}
}
