// Modify only the returned account readback. All enrollment, custody,
// navigation and signed update operations run in the measured image.
import assert from 'node:assert/strict';
export function progressProbe(){
 let mutate,reads;
 return {
  async response(response){
   if(!mutate)return response;
   const body=await response.clone().json();
   const row=body.result?.structuredContent?.data?.userAccount;
   if(!row?.onboardingProgress)return response;
   reads++;
   mutate(row.onboardingProgress,row.account);
   return Response.json(body);
  },
  async check(page){
   const pill='#home-onboarding-progress-pill';
   const flags=()=>page.locator('[role="tab"][data-progress-field]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.complete,n.dataset.skipped]));
   const cleared=['false','false'],verified=['true','false'],skipped=['false','true'];
   const expect=async text=>page.waitForFunction(([selector,text])=>document.querySelector(selector)?.textContent===text,[pill,text]);
   await expect('Setup 1/4');
   const invalid={
    completed:p=>p.completedSteps=4,
    verified:p=>p.verifiedSteps=2,
    total:p=>p.totalSteps=3,
    type:p=>p.profileConfigured='false',
    unknown:p=>p.skippedSteps=['other'],
    unrecorded:p=>{p.skippedSteps=['profile'];p.completedSteps++},
    omitted:(p,a)=>a.onboardingSkips=['profile'],
    duplicate:(p,a)=>{a.onboardingSkips=['profile'];p.skippedSteps=['profile','profile'];p.completedSteps++},
    order:(p,a)=>{a.onboardingSkips=['profile','identities'];p.skippedSteps=['identities','profile'];p.completedSteps+=2},
    subject:(p,a)=>a.subject='uor://another-holder',
    key:(p,a)=>a.publicKeyRaw='another-key',
    revoked:(p,a)=>a.revoked=true
   };
   for(const [name,change] of Object.entries(invalid)){
    mutate=change;
    reads=0;
    await page.reload();
    await page.waitForLoadState('networkidle');
    assert.ok(reads>0,name);
    assert.equal(await page.locator(pill).textContent(),'Setup progress unavailable',name);
    assert.deepEqual(await flags(),Array(4).fill(cleared),name);
   }
   mutate=undefined;
   await page.goto(new URL('/#onboarding',page.url()).href);
   await page.reload();
   await expect('Setup 1/4');
   await page.locator('#onb-tab-2').click();
   await page.locator('#onb-skip-profile-btn').click();
   await expect('Setup 2/4');
   await page.reload();
   await expect('Setup 2/4');
   assert.deepEqual(await flags(),[verified,skipped,cleared,cleared]);
   mutate=(p,a)=>{a.profile={displayName:'Test'};p.profileConfigured=true;p.verifiedSteps++};
   await page.reload();
   await expect('Setup 2/4');
   assert.deepEqual(await flags(),[verified,verified,cleared,cleared]);
   console.log('Progress refusals',Object.keys(invalid).length,'persisted skip and verification precedence passed');
  }
 };
}
