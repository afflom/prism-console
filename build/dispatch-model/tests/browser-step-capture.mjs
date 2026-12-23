// Intercepted, isolated I/O. Exercise the recorder with a real Chromium page.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createSessionRecorder,sha} from '../verifier/browser-capture.mjs';
import {browserSteps} from '../verifier/browser-steps.mjs';
const bundleBytes=readFileSync('build/handoff-files-child.json'),bundle=JSON.parse(bundleBytes);
const graph=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys;
const map=browserSteps(bundle,graph);
const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('installation'),ledgerSha256:sha('ledger')};
const rec=createSessionRecorder({ledger,bundleBytes});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const origin='https://capture.test';
try{
 const page=await browser.newPage();
 await rec.attachPage(page,origin);
 await page.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname;
   const body=path==='/'?'<a href="#scm" id="skip-to-main">Skip</a><nav id="personal-subnav">View</nav><div hidden id="acct-vault-list">Hidden</div>':
     bundle.assets[path]?.bodyText??JSON.stringify({result:{structuredContent:{}}});
   return route.fulfill({body,contentType:path==='/'?'text/html':'application/json',headers:{'x-prism-ledger':ledger.ledgerSha256}});
 });
 await page.goto(origin);
 await page.locator('#skip-to-main').click();
 await rec.observeView(page,origin,'#scm');
 await rec.observeView(page,origin,'personal-subnav');
 await assert.rejects(rec.observeView(page,origin,'acct-vault-list'));
 await assert.rejects(rec.observeView(page,origin,'#account'));
 await page.evaluate(async()=>{
   for(const path of ['/artifacts/uorc-rule-table-v1.json','/.well-known/oauth-authorization-server','/oauth/client-metadata.json'])
     await (await fetch(path)).text();
   await (await fetch('/mcp',{method:'POST',body:JSON.stringify({method:'tools/call',params:{name:'prism_compile'}})})).text();
 });
 await rec.flush();
 for(const key of ['skip-to-main','#scm','personal-subnav','uorc-rule-table-v1','/.well-known/oauth-authorization-server','/oauth/client-metadata.json','/mcp#prism_compile']){
   const ev=rec.evidenceForStep(key);
   for(const [field,value] of Object.entries(map.get(key)))assert.equal(ev?.[field],value,key+' '+field);
 }
 assert.equal(rec.evidenceForStep('/mcp#prism_verify_testnet'),null);
 assert.equal(rec.responsesOffLedger,0);
 const ui=createSessionRecorder({ledger,bundleBytes,captureBodies:false});
 const diagnostic=await browser.newPage();
 await ui.attachPage(diagnostic,origin);
 await diagnostic.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname;
   return route.fulfill({contentType:'text/html',body:'<button id="testnet-run-btn">Run</button>',
     headers:{'x-prism-ledger':path==='/mcp'?sha('different'):ledger.ledgerSha256}});
 });
 await diagnostic.goto(origin);
 await diagnostic.locator('button').click();
 await diagnostic.evaluate(()=>fetch('/mcp',{method:'POST',body:JSON.stringify({params:{name:'prism_compile'}})}).then(r=>r.text()));
 await ui.flush();
 assert.equal(ui.evidenceForStep('testnet-run-btn').event,'click');
 assert.equal(ui.evidenceForStep('/mcp#prism_compile'),null);
 assert.equal(ui.responsesOffLedger,1);
 assert.ok(ui.ledgerError);
 const candidateUuid='b'.repeat(80),candidateRevision='c'.repeat(64);
 const previewPage=await browser.newPage();
 await rec.attachPage(previewPage,origin);
 await previewPage.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.searchParams.get('candidate')==='preview'){
     return route.fulfill({status:400,body:'',contentType:'text/plain',headers:{'x-prism-ledger':ledger.ledgerSha256}});
   }
   if(u.searchParams.get('candidate')===candidateUuid){
     return route.fulfill({status:200,body:'<html><body>preview</body></html>',contentType:'text/html',
       headers:{'x-prism-ledger':ledger.ledgerSha256,'x-uor-candidate-uuid':candidateUuid,'x-uor-candidate-revision':candidateRevision}});
   }
   return route.fulfill({status:200,body:'<html><body>ok</body></html>',contentType:'text/html',headers:{'x-prism-ledger':ledger.ledgerSha256}});
 });
 await previewPage.goto(origin+'/');
 await previewPage.evaluate(()=>fetch('/?candidate=preview').then(r=>r.status));
 await rec.flush();
 assert.equal(rec.evidenceForStep('/?candidate=preview'),null,'400 literal /?candidate=preview must not match');
 await previewPage.evaluate(id=>fetch('/?candidate='+id).then(r=>r.status),candidateUuid);
 await rec.flush();
 const previewEv=rec.evidenceForStep('/?candidate=preview');
 assert.equal(previewEv?.kind,'request');
 assert.equal(previewEv?.httpStatus,200);
 assert.equal(previewEv?.ok,true);
 await previewPage.close();
 console.log('Seven observed steps, preview matching and four refusals on intercepted Chromium requests');
}finally{await browser.close()}
