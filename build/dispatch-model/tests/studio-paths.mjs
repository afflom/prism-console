import {canonical} from '../verifier/canonical.mjs';
import {blake3} from '@noble/hashes/blake3';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,boot,sourcePath,fixtureDirectory} from './runtime.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const owned=process.argv.includes('--ownership');
const review=process.argv.includes('--review');
const operation=process.argv.includes('--operation');
const child=process.argv.includes('--operation-child');
if(operation||child)assert.ok(!review&&!owned&&operation!==child&&process.argv.includes('--browser'));
const prefix=child?'build/studio-operation-native':operation?'build/studio-operation':review?'build/lexical':owned?'build/studio-owned':'build/studio-paths';
const raw=readFileSync(prefix+'.json'),doc=JSON.parse(raw);
assert.equal(hash(raw),child?'d91fa2632969a05de9c5e112655d1758cdd988fbfacfe949b7c3d5a12f798b3e':operation?'3b87e43dd8e20e00d258d5beb660ccda7d7aecdf06c15a364d93b585830158d7':review?'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc':owned?'784e60c946690b87c1471dc952fac5c7b7dfcde9632807ef63bc297c94b4a6d2':'f26824e38bf3c93f53a46a09d0e4d5bba84c75a46aed207e62400cfe3c129fa7');
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const edits=[{op:'setStudioPaths',value:'full'}];
const expectedSource=doc.manifest.sourceBlake3;
const ui='/artifacts/console-ui-model.json';
if(process.argv.includes('--browser')){
 if(operation||child)edits.push({op:'setStudioOperation',value:child?'first':'record_otel_signal'});
 if(review)edits.push({op:'setReviewPartLimit',value:30000},{op:'setAccountReads',value:3},{op:'setDraftFrameLimit',value:65536});
 await import('./fixtures.mjs');
 const {chromium}=await import('playwright');
 const {previewPolicy}=await import('./browser-draft.mjs');
 const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin!=='https://prism.uor.foundation')return route.abort();
     if(req.method()==='POST'||doc.manifest.dynamicPaths.includes(url.pathname)){
       const response=await host.runKernelRequest(kernel,null,new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()??undefined}),url);
       return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});
     }
     const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
     if(!asset)return route.fulfill({status:404,body:'{}'});
     return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
   });
   const {go,open}=await previewPolicy(page,kernel,true);
   for(const [i,edit] of edits.entries()){
     if(i)await open();
     await page.locator('#workspace-target').selectOption(edit.op);
     await page.locator('#workspace-value').fill(String(edit.value));
     await go('preview',/^Previewed/);
     assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()).operations,[edit]);
   }
   if(operation||child){
     await page.goto('https://prism.uor.foundation/#studio');
     await page.reload();
     const select=page.locator('#studio-op-select');
     await select.locator('option').first().waitFor({state:'attached'});
     const initial=await select.inputValue();
     const first=await select.locator('option').first().getAttribute('value');
     assert.notEqual(first,'record_otel_signal');
     assert.equal(initial,child?'record_otel_signal':first);
     const batch=JSON.parse(await page.locator('#studio-payload-input').inputValue());
     assert.equal(batch[0].op,initial);
     console.log('initial',initial);
   }
   assert.deepEqual(errors,[]);
   writeFileSync(prefix+'-browser.json',JSON.stringify({image:hash(raw),chromium:browser.version(),edits},null,2)+'\n');
 }finally{await browser.close()}
}else{
 assert.ok(!review,'Use --browser for the combined preview and tests/handoff-review.mjs --studio for compilation');
 const portable=process.argv.includes('--portable');
 const send=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const run=(view,edits)=>send({action:'rebuild_workspace',context:{view,expectedSource,edits}});
 const rejected=[];
 for(const bad of [{value:''},{value:'<b>'},{value:'unknown'},{control:'payload'},{op:'setStudioField'}]){
   const result=await run('edit',[{...edits[0],...bad}]);
   assert.ok(result.isError,JSON.stringify(bad));
   rejected.push(result.structuredContent.code);
   console.log(rejected.at(-1));
 }
 assert.deepEqual(rejected,[...Array(3).fill("INVALID_EDIT_TEXT"),"UNSUPPORTED_EDIT_FIELD","UNSUPPORTED_EDIT"]);
 const result=await run('bundle',edits);
 assert.ok(!result.isError,result.structuredContent.code);
 const {checkpoint,bundle,releaseReady}=result.structuredContent;
 assert.deepEqual(checkpoint.operations,edits);
 assert.equal(releaseReady,false);
 const source=JSON.parse(doc.assets[sourcePath].bodyText);
 const fields=source.models[ui].configuration.studio.fields;
 assert.equal(fields.style,'compact');
 fields.style='full';
 assert.deepEqual(JSON.parse(bundle.assets[sourcePath].bodyText),source);
 const modelKappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical(source.models[ui])))).toString('hex');
 assert.deepEqual(JSON.parse(bundle.assets[ui].bodyText),{...source.models[ui],modelKappa});
 const bytes=JSON.stringify(bundle);
 assert.ok(Buffer.byteLength(bytes)<8388608);
 const oldKappa=JSON.parse(doc.assets[ui].bodyText).modelKappa;
 const emitted=doc.assets['/manager-app.js'].bodyText.replaceAll(oldKappa,modelKappa);
 assert.ok(bundle.assets['/manager-app.js'].bodyText===emitted);
 assert.equal(hash(bytes),owned?'3418f76c658fba8a7a962cb07e0dafee05f9220fb3e36500f35d023a6a40d367':'daddd6bdceb5de91383c73feb0f909fdce777194e41f024821f8f92ebfdc2dcd');
 assert.equal(bundle.manifest.sha256,doc.manifest.sha256);
 const revert=await run('edit',[...edits,{op:'setStudioPaths',value:'compact'}]);
 assert.ok(!revert.isError,revert.structuredContent.code);
 const engine=portable?'portable':'native';
 writeFileSync(prefix+'-'+engine+'.json',bytes);
 console.log(engine,hash(bytes),rejected);
}
