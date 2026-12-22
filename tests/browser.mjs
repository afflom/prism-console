import {createHash} from 'node:crypto';
import {checkDiagnostics} from './diagnostics.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixtureDirectory,loadHost,boot} from './runtime.mjs';
import './fixtures.mjs';
import {observeLimit} from './reader.mjs';
import {draftRoundtrip,policyRoundtrip,readerRoundtrip} from './browser-draft.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const doc=JSON.parse(fs.readFileSync('build/bundle.json','utf8'));
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'test');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900}});
 const errors=[],revisions=[];let rebuilds=0,restored;
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))});
 await page.route('**/*',async route=>{
  const request=route.request();const url=new URL(request.url());
  if(url.origin!=='https://prism.uor.foundation')return route.abort();
  if(!['GET','HEAD'].includes(request.method())||(doc.manifest.previewParam&&url.searchParams.has(doc.manifest.previewParam))||doc.manifest.dynamicPaths.includes(url.pathname)||doc.manifest.dynamicPrefixes.some(p=>url.pathname.startsWith(p))){
   if(url.pathname==='/mcp'&&request.method()==='POST'&&request.postDataJSON().params?.arguments?.action==='rebuild_workspace')rebuilds++;
   if(url.pathname==='/mcp'&&request.method()==='POST'&&request.postDataJSON().params?.name==='prism_workspace_draft'){
     const a=request.postDataJSON().params.arguments;
     revisions.push({action:a.action,raw:'checkpoint' in a||'contentText' in a,reference:a.reference});
   }
   const req=new Request(url,{method:request.method(),body:request.postData()??undefined,headers:request.headers()});
   try{
    const result=await host.runKernelRequest(kernel,null,req,url);
    const body=await result.text();
    if(url.pathname==='/mcp'&&request.method()==='POST'&&request.postDataJSON().params?.arguments?.context?.view==='bundle')
      restored=JSON.parse(body).result.structuredContent;
    return route.fulfill({status:result.status,contentType:result.headers.get('content-type')||'application/json',body});
   }catch{return route.fulfill({status:503,body:'{}'})}
  }
  const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
  if(!asset)return route.fulfill({status:404,body:'{}'});
  return route.fulfill({status:200,contentType:asset.contentType,body:Buffer.from(asset.body)});
 });
 if(process.argv.includes('--policy-session')){
   const {reference,shownPolicy,open,go}=await policyRoundtrip(page,kernel);
   assert.deepEqual(errors,[]);
   assert.deepEqual(revisions.map(row=>row.action),['save_revision','open_revision']);
   assert.ok(revisions.every(r=>!r.raw));
   assert.equal(revisions[1].reference,reference);
   const reader=await readerRoundtrip(page,open,go);
   assert.deepEqual(errors,[]);
   assert.deepEqual(revisions.slice(2).map(r=>r.action),['save_revision','open_revision']);
   assert.ok(revisions.every(r=>!r.raw));
   assert.equal(revisions[3].reference,reader.reference);
   await observeLimit(doc,reader,restored);
   const agent=JSON.parse(fs.readFileSync('build/private-flow-report.json'));
   assert.equal(agent.bundleSha256,createHash('sha256').update(JSON.stringify(doc)).digest('hex'));
   assert.equal(reference.split('@')[0],agent.stored.reference.split('@')[0]);
   assert.notEqual(reference,agent.stored.reference);
   assert.equal(agent.traces[0].start.bundleBlake3,shownPolicy.bundle);
   console.log('Chromium saved and reopened a private flow policy and previewed a child. The independent agent saved identical content in a different record.');
 }else{
 await page.goto('https://prism.uor.foundation/#compiler');
 const button=page.locator('#comp-run-btn');
 await button.waitFor({state:'visible',timeout:8000});
 await button.click();
 await page.waitForFunction(()=>{const text=document.getElementById('comp-output').textContent;return !/^(Compiling|Ready)/.test(text)},{},{timeout:30000});
 const output=await page.locator('#comp-output').textContent();console.log(output.slice(0,240));
 const report=JSON.parse(output);assert.equal(report.bundleBlake3,'blake3:'+host.blake3Hex(fs.readFileSync('build/bundle.json')));
 assert.deepEqual(report.runtimeCoverage,JSON.parse(fs.readFileSync('build/receipt.json')).runtimeCoverage);
 assert.equal(await page.locator('#workspace-graph details').count(),6);
 await page.locator('#workspace-graph summary').nth(1).click();
 await page.locator('#workspace-graph details').nth(1).locator('code').waitFor({state:'visible'});
 await page.screenshot({path:'build/compiler.png'});
 assert.equal(rebuilds,1);assert.deepEqual(errors,[]);
 await page.locator('#workspace-editor summary').click();
 await page.locator('#workspace-value').fill('Testnet console');
 await page.locator('#workspace-preview').click();
 await page.waitForFunction(()=>{
   const status=document.getElementById('workspace-status').textContent;
   return status&&!status.includes('Checking');
 },null,{timeout:30000});
 assert.match(await page.locator('#workspace-status').textContent(),/^Previewed/);
 const fork=JSON.parse(await page.locator('#comp-output').textContent());
 assert.equal(fork.operations[0].value,'Testnet console');
 assert.notEqual(fork.bundle,report.bundleBlake3);assert.notEqual(fork.source,report.source);
 assert.equal(await page.title(),'Prism Console');
 await page.screenshot({path:'build/editor.png'});
 await page.locator('#workspace-save').click();
 await page.waitForFunction(()=>document.getElementById('workspace-status').textContent.includes('Unlock'),null,{timeout:5000});
 assert.deepEqual(errors,[]);
 await page.goto('https://prism.uor.foundation/#testnet');
 await page.locator('#testnet-run-btn').click({timeout:6000});
 await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:30000});
 const suite=JSON.parse(await page.locator('#testnet-output').textContent());
 fs.writeFileSync('build/browser-report.json',JSON.stringify(suite,null,2));
 assert.equal(suite.allPassed,false);
 assert.ok(suite.results.some(row=>row.id==='J-11-in-prism-compiler' && row.pass===true && row.detail.startsWith('81 ')));
 assert.equal(suite.expectedJourneys,37);
 assert.equal(suite.total,37);assert.equal(suite.executedJourneys,suite.results.length);
 assert.equal(suite.results.find(r=>r.id==='MJ-38')?.pass,true);
 assert.ok(suite.missingJourneys.includes('J-32-onboarding-oidc-link-and-verify'));
 assert.deepEqual(errors,[]);
 console.log('Browser Testnet recorded',suite.passed,'positive diagnostics with',suite.missingJourneys.length,'missing journeys and refused approval');
 console.log('Browser compilation, editable model preview and locked-account refusal passed');
 await checkDiagnostics(page,doc,suite);
 const trace=await draftRoundtrip(page,kernel);
 assert.deepEqual(revisions.map(r=>r.action),Array(4).fill(['save_revision','open_revision']).flat());
 assert.ok(revisions.every(r=>!r.raw));
 for(const i of [2,4,6])assert.equal(revisions[i].reference,revisions[i-1].reference);
 assert.deepEqual(errors,[]);
 const {bundle,checkpoint,checkpointBlake3,bundleBlake3}=restored;
 assert.equal(bundleBlake3,trace.shown.bundle);
 assert.equal('blake3:'+host.blake3Hex(Buffer.from(JSON.stringify(bundle))),bundleBlake3);
 const cold=await host.decodeKernelBundle(bundle,null,trace.shown.kernel,0,new Set(),'test');
 const runs=[];
 for(const portable of [false,true]){
   const call=await boot(host,cold.wasmBytes,cold.assets,portable);
   const context={view:'run',prism:'prism-compiler',state:'Idle',event:'summon'};
   const r=await call({action:'rebuild_workspace',context});
   assert.equal(r.structuredContent.nextState,'OfflineReady');
   const {prism,state,event,nextState,executedBy,sourceBlake3}=r.structuredContent;
   runs.push({engine:portable?'portable':'native',prism,state,event,nextState,executedBy,sourceBlake3});
 }
 const bundleSha256=createHash('sha256').update(JSON.stringify(doc)).digest('hex');
 fs.writeFileSync('build/diagram-report.json',JSON.stringify({bundleSha256,...trace,checkpoint,checkpointBlake3,runs},null,2)+'\n');
 }
}finally{await browser.close()}
