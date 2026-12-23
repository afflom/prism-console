import {chromium} from 'playwright';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
const raw=readFileSync(process.argv[2]),doc=JSON.parse(raw);
// Controls exercise the full browser flow. Keep the served model and
// snapshot intact. Change only the public summary reply, once per run.
const control=process.argv[4];
assert.ok(process.argv.length<=5&&[undefined,'--stale-summary','--missing-summary'].includes(control));
let altered=0;
const sha=x=>createHash('sha256').update(x).digest('hex');
const ui=JSON.parse(doc.assets['/artifacts/console-ui-model.json'].bodyText);
const ids=ui.userJourneys.filter(j=>j.probe).map(j=>j.id);
assert.equal(ids.length,26);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'test');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!=='https://prism.uor.foundation')return route.abort();
   if(!['GET','HEAD'].includes(req.method())||(doc.manifest.previewParam&&url.searchParams.has(doc.manifest.previewParam))||doc.manifest.dynamicPaths.includes(url.pathname)||doc.manifest.dynamicPrefixes.some(p=>url.pathname.startsWith(p))){
     const response=await host.runKernelRequest(kernel,null,new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()??undefined}),url);
     let body=await response.text();
     if(control&&url.pathname==='/mcp'&&req.method()==='POST'){
       const message=JSON.parse(req.postData());
       if(message.id===103&&message.params?.name==='execute_graphql'&&message.params.arguments?.query==='query { prismSummaries }'){
         const reply=JSON.parse(body),rows=reply.result.structuredContent.data.prismSummaries;
         assert.ok(response.ok&&rows.length>1&&!body.includes('1.34.0'));
         assert.deepEqual(rows,JSON.parse(doc.assets['/mcp-snapshot.json'].bodyText).prismSummaries);
         if(control==='--stale-summary')reply.result._meta={...reply.result._meta,version:'1.34.0'};
         else rows.pop();
         body=JSON.stringify(reply);
         altered++;
       }
     }
     return route.fulfill({status:response.status,contentType:'application/json',body});
   }
   const a=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
   if(!a)return route.fulfill({status:404,body:'{}'});
   return route.fulfill({contentType:a.contentType,body:Buffer.from(a.body)});
 });
 await page.goto('https://prism.uor.foundation/#testnet');
 await page.locator('#testnet-run-btn').click();
 await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:360000});
 const report=JSON.parse(await page.locator('#testnet-output').textContent());
 const results=report.results.filter(r=>ids.includes(r.id));
 assert.deepEqual(results.map(r=>r.id),ids);
 console.log(results.filter(r=>!r.pass).map(r=>[r.id,r.detail]),errors);
 if(control){
   assert.equal(altered,1);
   const summary=results.find(row=>row.id.startsWith('J-28-'));
   assert.equal(summary.pass,false,'J-28 accepted '+control);
   assert.deepEqual(summary.evidence.rejected,['clean']);
   assert.equal(summary.evidence.values.clean,false);
 }
 writeFileSync(process.argv[3],JSON.stringify({image:sha(raw),browser:browser.version(),results,control},null,2)+'\n');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
