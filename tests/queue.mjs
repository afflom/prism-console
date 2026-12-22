import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixtureDirectory} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';

export async function inspectQueue({page,doc,kernel,run,first,current,signing,change}){
 const by=id=>page.locator('#'+id);
 await by('studio-schema-fields').getByLabel('summary',{exact:true}).fill('Second contributor submission');
 const second=JSON.parse(await run()).candidateUuid;
 assert.match(second,/^[a-f0-9]{80}$/);
 assert.notEqual(first,second);
 const count=capturedPosts.length;
 const raw=await page.evaluate(async()=>{
   const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
   const db=await new Promise((resolve,reject)=>{const open=indexedDB.open('uor-identity-custody-v1',1);open.onsuccess=()=>resolve(open.result);open.onerror=reject});
   const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
   keys.put([publicKeyRaw],'vault-index');
   keys.put({certificate:{subject:'uor://queue-reviewer',publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
   await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
   db.close();return publicKeyRaw;
 });
 kernel.publisherDirectory.issuedCertificates.push(...fixtureDirectory({subject:'uor://queue-reviewer',publicKey:{raw},role:'maintainer'}).issuedCertificates);
 await page.goto('https://prism.uor.foundation/#explorer');
 await page.reload();
 await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('queue-reviewer'));
 const feed=JSON.parse(doc.assets['/catalog/uor-foundation.json'].bodyText);
 const app=feed.items.find(x=>x.route==='#scm');
 await by('exp-quick-uor-btn').click();
 const candidate=by('explorer-items').locator('article').filter({hasText:app.name});
 await candidate.getByText('Install to Drawer').click();
 await by('prism-viewport-scm').waitFor();
 await by('dock-drawer-toggle').click();
 await by('drawer-search-input').fill('Release Authority');
 await by('drawer-dev-grid').getByText(app.name,{exact:true}).waitFor();
 await by('drawer-close-btn').click();
 await by('scm-validity-filter').selectOption('all');
 const orders=[];
 async function expectRows(...ids){
   await page.waitForFunction(ids=>{
     const cards=Array.from(document.querySelectorAll('#scm-proposals-list article'));
     return cards.length===ids.length&&cards.every((c,i)=>c.innerText.includes(ids[i]));
   },ids,{timeout:5000});
   orders.push(ids);
 }
 await expectRows(second,first);
 assert.equal(current().find(p=>p.candidateUuid===first).status,'superseded');
 assert.equal(current().find(p=>p.candidateUuid===second).status,'ready_to_sign');
 await by('scm-sort').selectOption('oldest');
 await expectRows(first,second);
 await by('scm-search').fill(first);
 await expectRows(first);
 const output=by('scm-sign-status');
 await by('scm-sign-top-btn').click();
 await output.getByText('No eligible ready_to_sign proposal in queue.',{exact:true}).waitFor();
 await by('scm-search').fill('');
 await expectRows(first,second);
 await by('scm-validity-filter').selectOption('eligible');
 await expectRows(second);
 change();
 await by('scm-sign-top-btn').click();
 await output.getByText('Queue changed. Review the proposal again.',{exact:true}).waitFor();
 await expectRows();
 assert.equal(capturedPosts.length,count);
 assert.deepEqual(signing,[]);
 const {bundleSha256}=JSON.parse(fs.readFileSync('build/studio-report.json'));
 const report={id:'J-10-install-scm-stakeholder-app',bundleSha256,
   scope:'Chromium with a disposable maintainer and two signed contributor proposals on a simulated ledger',
   steps:['exp-quick-uor-btn','scm-validity-filter','scm-sort','scm-search','scm-sign-top-btn'],
   installed:app.uri,route:app.route,orders,signingRequests:signing.length,writes:capturedPosts.length-count};
 fs.writeFileSync("build/queue-report.json",JSON.stringify(report,null,2));
 console.log('SCM installed from publisher catalog. Hidden and changed selections refused before signing.');
}
