// Only the enrolled loopback holder runs these browser controls. A passing
// baseline does not authorize a reconciliation when the full suite fails.
import assert from 'node:assert/strict';
export async function diagnostics(page,origin='https://bridge.test'){
 const attempts=[];
 const watch=req=>{
   if(/testnet-reconciliation|submitGraphDelta|submitReleaseSignature/.test(req.postData()||''))attempts.push(req.method());
 };
 page.on('request',watch);
 try{
   await page.goto(origin+'/#testnet');
   await page.locator('#testnet-run-btn').click();
   await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:240000});
   const suite=JSON.parse(await page.locator('#testnet-output').textContent());
   const baseline=suite.results.filter(row=>/^J-(0[1-9]|1[0-4])-/.test(row.id));
   assert.equal(baseline.length,14);
   assert.equal(new Set(baseline.map(row=>row.id)).size,14);
   assert.ok(baseline.every(row=>row.pass===true));
   const {blocked,registered,drift,samples,orphans}=baseline.find(row=>row.id.startsWith('J-13-')).evidence;
   assert.deepEqual(blocked,[]);
   assert.deepEqual(drift,[]);
   assert.equal(orphans,0);
   assert.equal(samples.length,40);
   assert.ok(samples.every(s=>s.ratio>=s.minimum));
   assert.equal(suite.allPassed,false);
   const warning='Testnet did not qualify this workspace. No patch was proposed.';
   await page.locator('#testnet-ratchet-btn').click();
   await page.waitForFunction(text=>document.getElementById('testnet-output').textContent===text,warning,{timeout:240000});
   assert.deepEqual(attempts,[]);
   console.log('Baseline 14/14, 40 contrast checks and ratchet refusal');
   return {baseline:baseline.map(row=>row.id).sort(),blocked,registered,drift,samples,orphans,
     fullSuite:suite.allPassed,warning,attempts};
 }finally{page.off('request',watch)}
}
