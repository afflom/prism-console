// Generate the graph batch in Schema Studio with ordinary form controls.
// Only the local fixture creates a signer. No live writes or external network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {readerSigningImage} from '../verifier/signing-journey.mjs';
const input=fs.readFileSync('build/reader-signing.json');
assert.equal(createHash('sha256').update(input).digest('hex'),readerSigningImage);
const plans=[];
const bundle=JSON.parse(input);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
const origin='https://prism.uor.foundation',subject='uor://studio-types-browser';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const errors=[],calls=[];
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 page.setDefaultTimeout(15000);
 page.on('pageerror',error=>errors.push(error.message));
 const by=id=>page.locator('#'+id);
 await page.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/mcp'||u.pathname==='/graphql'){
   const args=r.postDataJSON()?.params?.arguments,query=args?.query??'';
   const name=(query.match(/(evaluateGraphDelta|prepareGraphDeltaStatement|submitGraphDelta)\(/)||[])[1];
   if(args?.context?.view==='handoff')plans.push({summary:args.context.summary,operations:args.context.operations});
   const reply=await host.runKernelRequest(kernel,null,new Request(origin+u.pathname,{method:r.method(),headers:r.headers(),body:r.postData()}),u);
   const text=await reply.text();
   if(name)calls.push(name);
   return route.fulfill({status:reply.status,contentType:'application/json',body:text});
  }
  const asset=decoded.assets.get(u.pathname==='/'?'/index.html':u.pathname);
  if(!asset)return route.fulfill({status:404,body:'{}'});
  return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
 });
 await page.goto(origin+'/#studio');
 const raw=await page.evaluate(async subject=>{
  const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
  const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
  const db=await new Promise((resolve,reject)=>{const open=indexedDB.open('uor-identity-custody-v1',1);open.onsuccess=()=>resolve(open.result);open.onerror=reject});
  const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
  keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
  keys.put([publicKeyRaw],'vault-index');
  keys.put({certificate:{subject,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
  await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
  db.close();return publicKeyRaw;
 },subject);
 kernel.publisherDirectory=fixtureDirectory({subject,publicKey:{raw},role:'maintainer'});
 await page.reload();
 await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('studio-types-browser'));
 await by('studio-op-select').locator('option').first().waitFor({state:'attached'});
 const selector=page.locator('#studio-op-select');
 const options=await selector.locator('option').evaluateAll(items=>items.map(el=>el.value));
 const box=page.locator('#studio-payload-input'),workspace=page.locator('#workspace-operations');
 assert.ok(options.includes('upsert_concern'));
 await selector.selectOption('upsert_concern');
 // Only read the generated batch for assertions. Use the browser clipboard between views.
 const edit={prism:'otel',id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'};
 for(const [name,value] of Object.entries(edit)){
  const field=by('studio-schema-fields').getByLabel(name,{exact:true});
  await field.click();await page.keyboard.press('ControlOrMeta+A');await page.keyboard.type(value);
 }
 const batch=JSON.parse(await box.inputValue());
 const {prism,...payload}=edit;
 assert.deepEqual(batch,[{op:'upsert_concern',prism,payload}]);
 assert.equal(await by('studio-raw-details').evaluate(n=>n.open),false);
 await by('studio-eval-btn').click();
 await page.waitForFunction(()=>document.getElementById('studio-output').textContent.trim().length>0);
 assert.equal(JSON.parse(await by('studio-output').textContent()).admissible,true);
 await page.locator('#studio-raw-details > summary').click();
 await box.click();
 await page.keyboard.press('Control+A');
 await page.keyboard.press('Control+C');
 await page.goto(origin+'/#compiler');
 await page.locator('#workspace-editor summary').click();
 assert.deepEqual(JSON.parse(await box.inputValue()),batch);
 assert.equal(await workspace.inputValue(),'');
 await workspace.click();
 await page.keyboard.press('Control+V');
 assert.deepEqual(JSON.parse(await workspace.inputValue()),batch);
 console.log('Studio batch accepted and transferred through the browser');
 const action=async id=>{
  await by('workspace-'+id).click();
  await page.waitForFunction(()=>!/^Checking|^Saving encrypted/.test(document.getElementById('workspace-status').textContent),null,{timeout:180000});
  const s=await by('workspace-status').textContent();
  console.log(id,s.split(' · ')[0]);
  return s;
 };
 await by('workspace-value').fill('SCM Review');
 assert.match(await action('preview'),/^Previewed/);
 await by('workspace-summary').fill('Review a Testnet model edit');
 assert.match(await action('handoff'),/^Review the changes/);
 assert.equal(capturedPosts.length,0);assert.deepEqual(errors,[]);
 assert.deepEqual(plans,[{summary:'Review a Testnet model edit',operations:batch}]);
 const revised='Review the updated Testnet model edit';
 await by('workspace-summary').fill(revised);
 assert.match(await action('handoff'),/^Review the changes/);
 assert.deepEqual(plans.at(-1),{summary:revised,operations:batch});
 assert.equal(plans.length,2);
 assert.equal(capturedPosts.length,0);
 assert.match(await action('handoff'),/^Saved SCM draft/);
 assert.ok(capturedPosts.length>0);
 assert.ok(!calls.includes('submitGraphDelta'));
 assert.deepEqual(errors,[]);
 console.log('Revised handoff confirmed. Isolated draft only.');
}finally{await browser.close()}
