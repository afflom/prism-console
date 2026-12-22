import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

export async function checkDiagnostics(page,doc,suite){
 const id='J-13-in-prism-testnet-j01-j14';
 const ui=JSON.parse(doc.assets['/artifacts/console-ui-model.json'].bodyText);
 const row=suite.results.find(r=>r.id===id);
 assert.equal(row.pass,false);
 const {blocked,drift,registered,samples,orphans}=row.evidence;
 assert.deepEqual(blocked,['J-14-cross-os-user-interop']);
 assert.equal(registered,ui.interactions.length);
 assert.deepEqual(drift,[]);
 assert.equal(orphans,0);
 assert.equal(samples.length,40);
 assert.ok(samples.every(s=>s.ratio>=s.minimum));
 const requests=[];
 const watch=req=>{
   const text=req.postData()||'';
   if(text.includes('testnet-reconciliation')||text.includes('submitGraphDelta')||text.includes('submitReleaseSignature'))requests.push(req.url());
 };
 page.on('request',watch);
 await page.goto('https://prism.uor.foundation/#testnet');
 await page.locator('#testnet-ratchet-btn').waitFor({state:'visible'});
 const settings=await page.evaluate(()=>{
   const output=document.querySelector('#testnet-output');
   window.ratchetRuns=[];
   const monitor=new MutationObserver(()=>{
     try{const r=JSON.parse(output.textContent);if(r.type==='uor.testnet.attestation.v1')window.ratchetRuns.push(r)}catch{}
   });
   monitor.observe(output,{childList:true,subtree:true,characterData:true});
   const root=document.documentElement;
   root.style.setProperty('--ink-1','var(--bg-canvas)','important');
   const button=document.querySelector('#comp-copy-btn');
   button.replaceWith(button.cloneNode(true));
   return ['data-theme','data-contrast'].map(k=>root.getAttribute(k));
 });
 await page.locator('#testnet-ratchet-btn').press('Enter');
 await page.waitForFunction(()=>document.querySelector('#testnet-output')?.textContent.includes('No patch was proposed.'),null,{timeout:120000});
 const warning=await page.locator('#testnet-output').textContent();
 const summary=await page.locator('#testnet-summary').textContent();
 const list=await page.evaluate(()=>window.ratchetRuns);
 assert.equal(list.length,1);
 assert.equal(list[0].allPassed,false);
 const altered=list[0].results.find(r=>r.id===id);
 assert.deepEqual(altered.evidence.drift,['comp-copy-btn.click']);
 assert.equal(altered.evidence.samples.filter(r=>r.ratio===1).length,2);
 assert.match(summary,/ FAIL$/);
 assert.deepEqual(await page.evaluate(()=>['data-theme','data-contrast'].map(k=>document.documentElement.getAttribute(k))),settings);
 page.off('request',watch);
 assert.deepEqual(requests,[]);
 const report={id,bundleSha256:createHash('sha256').update(JSON.stringify(doc)).digest('hex'),
   steps:['testnet-run-btn','testnet-ratchet-btn'],row,altered,summary,warning,requests,settings};
 fs.writeFileSync('build/diagnostics-report.json',JSON.stringify(report,null,2)+'\n');
 await page.reload();
}
