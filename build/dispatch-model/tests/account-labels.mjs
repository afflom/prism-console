import {canonical} from '../verifier/canonical.mjs';
import {blake3} from '@noble/hashes/blake3';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,boot,sourcePath,fixtureDirectory} from './runtime.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync('build/account-labels.json'),doc=JSON.parse(raw);
assert.equal(hash(raw),'7a3b3c29931e8d51ec7a5c5bd6091bb3ea162ff3a5250d156704b8fc7e782dca');
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const edits=[
 {op:'setDndLabel',value:'Quiet mode'},
 {op:'setStreamsLabel',value:'My streams'},
 {op:'setUpdatesLabel',value:'News & updates'},
 {op:'setAssistantsLabel',value:'Assistant alerts'}
];
const expectedSource=doc.manifest.sourceBlake3;
const ui='/artifacts/console-ui-model.json';
if(process.argv.includes('--browser')){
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
     await page.locator('#workspace-value').fill(edit.value);
     await go('preview',/^Previewed/);
     assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()).operations,[edit]);
   }
   assert.deepEqual(errors,[]);
   writeFileSync('build/account-labels-browser.json',JSON.stringify({image:hash(raw),chromium:browser.version(),edits},null,2)+'\n');
 }finally{await browser.close()}
}else{
 const portable=process.argv.includes('--portable');
 const send=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const run=(view,edits)=>send({action:'rebuild_workspace',context:{view,expectedSource,edits}});
 const rejected=[];
 for(const bad of [{value:''},{value:'<b>'},{value:'é'.repeat(49)},{control:'roles'},{op:'setMaintainerLabel'}]){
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
 const labels=source.models[ui].configuration.display.account.labels;
 Object.assign(labels,{dnd:'Quiet mode',streams:'My streams',updates:'News & updates',assistants:'Assistant alerts'});
 assert.deepEqual(JSON.parse(bundle.assets[sourcePath].bodyText),source);
 const modelKappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical(source.models[ui])))).toString('hex');
 assert.deepEqual(JSON.parse(bundle.assets[ui].bodyText),{...source.models[ui],modelKappa});
 const bytes=JSON.stringify(bundle);
 const engine=portable?'portable':'native';
 writeFileSync('build/account-labels-'+engine+'.json',bytes);
 console.log(engine,hash(bytes),rejected);
}
