import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,fixtureDirectory} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const bindings=process.argv.includes('--bindings');
const prefix=bindings?'build/bindings-':'build/surface-';
const raw=readFileSync(bindings?'build/surface-bindings.json':'build/surface-client.json'),doc=JSON.parse(raw);
assert.equal(sha(raw),bindings?'31568950c4b9064ef18a3c6075862179392e89dfe54464770d1bc1c8d8999243':'4380687825fdcfb713dac3fc03105523613a3f4b9b68cb1111699878929a6aec');
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decode=b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const edits=[{op:'setFlowPolicy',field:'initialCredits',value:2}];
if(bindings)edits.push({op:'setSurfaceFormat',value:'image/svg+xml'});
if(!process.argv.includes('--browser')){
 const base=await decode(doc),portable=process.argv.includes('--portable');
 const run=await boot(host,base.wasmBytes,base.assets,portable);
 const rebuild=edits=>run({action:'rebuild_workspace',context:{expectedSource:doc.manifest.sourceBlake3,view:'bundle',edits}});
 const bad=await rebuild([{...edits[0],value:0}]);
 assert.equal(bad.structuredContent.code,'INVALID_FLOW_POLICY_VALUE');
 if(bindings){
   for(const bad of [{value:'application/json'},{value:'text/javascript'},{control:'seal'},{value:'<script>'}]){
     const r=await rebuild([{...edits[1],...bad}]);
     assert.equal(r.isError,true);
     console.log(r.structuredContent.code);
   }
 }
 const result=await rebuild(edits);
 assert.ok(!result.isError,result.structuredContent.code);
 const {bundle,checkpoint,releaseReady}=result.structuredContent;
 assert.deepEqual(checkpoint.operations,edits);
 assert.equal(releaseReady,false);
 const child=await decode(bundle),send=await boot(host,child.wasmBytes,child.assets,portable);
 const start=(await send({action:'create',flowId:'policy',steps:[{id:'a'},{id:'b'},{id:'c'}]},'prism_flow_run')).structuredContent;
 assert.equal(start.credits,2);
 const bytes=JSON.stringify(bundle);
 writeFileSync(prefix+(portable?'portable':'native')+'.json',bytes);
 console.log(sha(bytes));
}
else{
 const child=readFileSync(prefix+'native.json');
 assert.ok(child.equals(readFileSync(prefix+'portable.json')));
 const {chromium}=await import('playwright');
 const {previewPolicy}=await import('./browser-draft.mjs');
 await import('./fixtures.mjs');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 async function check(bytes,credits){
   const bundle=JSON.parse(bytes),decoded=await decode(bundle);
   const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
   const page=await browser.newPage({serviceWorkers:'block'});
   const errors=[];
   let corrupt;
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin!=='https://prism.uor.foundation')return route.abort();
     if(req.method()==='POST'||bundle.manifest.dynamicPaths.includes(url.pathname)){
       const response=await host.runKernelRequest(kernel,null,new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()??undefined}),url);
       let body=await response.text();
       if(corrupt&&url.pathname==='/mcp'){
         const reply=JSON.parse(body),surface=reply.result?.structuredContent?.data?.emitConsoleSurface;
         if(corrupt==='body'&&surface){surface.bodyText+='changed';body=JSON.stringify(reply)}
         const data=reply.result?.structuredContent?.data;
         if(corrupt!=='body'&&data?.verifyEmissionReceipt){
           data.verifyEmissionReceipt=corrupt.value;
           body=JSON.stringify(reply);
         }
       }
       return route.fulfill({status:response.status,contentType:'application/json',body});
     }
     const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
     if(!asset)return route.fulfill({status:404,body:'{}'});
     return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
   });
   await page.goto('https://prism.uor.foundation/#compiler');
   const results=await page.evaluate(async()=>{
     const flow=window.uorFlowClient,emission=window.uorEmissionClient;
     const model=await flow.getFlowControlModel();
     const steps=Array.from({length:5},(_,i)=>({id:'task'+i}));
     const start=await flow.createFlowRun('policy',steps);
     const override=await flow.createFlowRun('override',steps,1);
     const next=await flow.advanceFlowRun('policy',{type:'dispatch_ready'},start);
     const surface=await emission.emitSurfaceViaGraphQL('uor://prism/prisms/shell');
     let refused=0;
     for(const k of ['origin','sourceModelKappa','emissionTagSha256']){
       const item=structuredClone(surface);
       delete item.emissionReceipt[k];
       try{emission.verifyEmissionBeforeRender(item)}catch(error){
         if(!error.message.includes('UNEMITTED_OR_INJECTED'))throw error;
         refused++;
       }
     }
     return {policy:model.backpressurePolicy.initialCredits,credits:start.credits,explicit:override.credits,
       dispatched:next.dispatchedStepIds.length,format:surface.contentType,rendered:surface.rendered,refused};
   });
   console.log(results);
   assert.deepEqual(results,{policy:credits,credits,explicit:1,dispatched:credits,format:bindings&&credits===2?'image/svg+xml':'text/html; charset=utf-8',rendered:true,refused:3});
   const invalid=[false,'false',1,{},null,undefined].map(verified=>({verified}));
   invalid.push(null);
   for(const fault of ['body',...invalid.map(value=>({value}))]){
     corrupt=fault;
     await assert.rejects(page.evaluate(()=>window.uorEmissionClient.emitSurfaceViaGraphQL('uor://prism/prisms/shell')),/seal mismatch/);
   }
   corrupt=undefined;
   if(credits===4){
     const {go}=await previewPolicy(page,kernel,true);
     if(bindings){
       await page.locator('#workspace-target').selectOption('setSurfaceFormat');
       await page.locator('#workspace-value').fill(edits[1].value);
     }else{
     await page.locator("#workspace-target").selectOption("setFlowPolicy/initialCredits");
     await page.waitForFunction(()=>document.getElementById("workspace-value").value==="4",null,{timeout:120000});
     await page.locator("#workspace-value").fill("2");
     }
     await go("preview",/^Previewed/);
     const shownPolicy=JSON.parse(await page.locator("#comp-output").textContent());
     assert.deepEqual(shownPolicy.operations,bindings?[edits[1]]:edits);
   }
   assert.deepEqual(errors,[]);
   await page.close();
   const {counts,modelTargets,generic}=runtimeReview(bundle).decisions;
   return {sha256:sha(bytes),counts,group:[...modelTargets,...generic].find(t=>t.entry==='verifyEmissionBeforeRender'),results,tamperedBodyRefused:true,malformedSealsRefused:invalid.length};
 }
 try{
   const edited=await check(child,2),editor=await check(raw,4);
   writeFileSync(prefix+'client-review.json',JSON.stringify({
     scope:'Offline Chromium with local kernel and disposable identity',chromium:browser.version(),edits,editor,edited
   },null,2)+'\n');
 }finally{await browser.close()}
}
