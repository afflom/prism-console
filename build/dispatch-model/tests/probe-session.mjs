import {reviewBrowserProbes} from '../verifier/browser-probes.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
export async function probeSession(page,doc,errors){
 await page.goto('https://prism.uor.foundation/#testnet');
 const output=async()=>{
   await page.locator('#testnet-run-btn').click({timeout:6000});
   await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:120000});
   return JSON.parse(await page.locator('#testnet-output').textContent());
 };
 const report=await output();
 if(process.argv.includes('--diagnostics')){
   const {checkDiagnostics}=await import('./diagnostics.mjs');
   await checkDiagnostics(page,doc,report);
 }
 const bundleSha256=createHash('sha256').update(JSON.stringify(doc)).digest('hex');
 fs.writeFileSync('build/probe-browser.json',JSON.stringify({bundleSha256,report},null,2));
 console.log('Probes',report.passed,'of',report.total,report.results.filter(x=>!x.pass).map(x=>[x.id,x.detail]));
 assert.equal(report.passed,26);assert.equal(report.total,37);
 assert.equal(report.missingJourneys.length,8);
 assert.equal(report.allPassed,false);
 assert.deepEqual(errors,[]);
 const ui=JSON.parse(doc.assets['/artifacts/console-ui-model.json'].bodyText);
 const inspection=JSON.parse(fs.readFileSync('build/independent-report.json'));
 assert.equal(bundleSha256,inspection.bundleSha256);
 const review=r=>reviewBrowserProbes(ui,r,inspection);
 const replay=review(report);
 assert.equal(replay.passed,25);
 let rejected=0;
 const negative=change=>{
   const changed=structuredClone(report);
   change(changed);
   assert.throws(()=>review(changed),assert.AssertionError);
   rejected++;
 };
 for(const {id} of ui.userJourneys.filter(j=>j.probe)){
   const row=r=>r.results.find(x=>x.id===id);
   negative(r=>row(r).pass=!row(r).pass);
   negative(r=>row(r).detail+=' altered');
   negative(r=>row(r).evidence.rejected.push('other'));
   negative(r=>{const v=row(r).evidence.values;delete v[Object.keys(v)[0]]});
   negative(r=>{const v=row(r).evidence.values;v[Object.keys(v)[0]]=null});
 }
 negative(r=>[r.results[0].id,r.results[1].id]=[r.results[1].id,r.results[0].id]);
 negative(r=>r.modelKappa+='0');
 negative(r=>r.bundleBlake3+='0');
 negative(r=>r.sourceBlake3+='0');
 negative(r=>r.results.push(r.results[0]));
 negative(r=>r.results.shift());
 negative(r=>{const row=r.results.find(x=>x.id.startsWith('J-11-'));row.evidence.values.cases=1;row.detail='1 state and event checks'});
 const changed=structuredClone(ui);
 changed.userJourneys.find(j=>j.probe).probe.checks[0][2]=false;
 assert.throws(()=>reviewBrowserProbes(changed,report,inspection),assert.AssertionError);
 await page.goto('https://prism.uor.foundation/#testnet');
 await page.route('**/artifacts/console-ui-model.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(changed)}));
 await page.locator('#testnet-output').evaluate(node=>node.textContent='');
 const invalid=await output();
 assert.deepEqual(invalid.results,[{id:'testnet-exception',pass:false,detail:'Self-test model does not match the executing console.'}]);
 assert.equal(invalid.allPassed,false);
 assert.deepEqual(errors,[]);
 const result={bundleSha256,...replay,rejected,changedModelRefused:true};
 fs.writeFileSync('build/probe-integrity.json',JSON.stringify(result,null,2));
 console.log('Anonymous replay',result);
}
