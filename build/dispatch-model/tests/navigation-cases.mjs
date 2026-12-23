import assert from 'node:assert/strict';

export const navigationCases={
 'J-01':async({page,origin,seen,gone,focused,click,attr,by,fill,record})=>{
  await page.goto(origin+'/#home');await seen('prism-home-panel');
  await page.keyboard.press('Tab');await focused('skip-to-main');
  await page.keyboard.press('Enter');await record('skip-to-main');
  await focused('main-content');
  await click('nav-home');await seen('prism-home-panel');
  assert.doesNotMatch(await by('prism-home-panel').innerText(),/\b(SCM|testnet|compiler|studio)\b/i);
  await click('noti-toggle-btn');await seen('noti-shade');await attr('noti-toggle-btn','aria-expanded','true');
  await click('noti-dismiss-btn');await gone('noti-shade');await attr('noti-toggle-btn','aria-expanded','false');
  return {focus:'main-content',visiblePanel:'prism-home-panel',notification:'closed'};
 },
 'J-03':async({page,origin,seen,gone,focused,click,attr,by,fill,record})=>{
  await click('dock-drawer-toggle');await focused('drawer-search-input');
  const core=by('drawer-core-grid');
  const before=await core.locator('button').count();
  await fill('drawer-search-input','Explorer');
  const filtered=await core.locator('button').count();
  assert.ok(filtered>0&&filtered<before);assert.match(await core.innerText(),/Explorer/i);
  for(const key of ['Tab','Shift+Tab'])for(let i=0;i<10;i++){
   await page.keyboard.press(key);
   assert.ok(await by('prism-app-drawer').evaluate(d=>d.contains(document.activeElement)),'Focus left drawer on '+key+' at '+i);
  }
  await fill('drawer-search-input','');await page.keyboard.press('Escape');await gone('prism-app-drawer');await focused('dock-drawer-toggle');
  await click('dock-drawer-toggle');await click('drawer-close-btn');await focused('dock-drawer-toggle');
  for(const name of ['browser','explorer']){await click('fav-btn-'+name);await seen('prism-viewport-'+name)}
  return {before,filtered,contained:20};
 },
 'J-15':async({page,origin,seen,gone,focused,click,attr,by,fill,record})=>{
  await click('noti-profile-btn');await click('pdrawer-dnd-toggle');await attr('pdrawer-dnd-toggle','aria-checked','true');
  await click('pdrawer-theme-dark');await click('pdrawer-nav-settings');await seen('prism-viewport-settings');
  await attr('set-theme-dark','aria-pressed','true');assert.match(await by('set-dnd-btn').innerText(),/On$/);
  await page.reload();await seen('prism-viewport-settings');await attr('set-theme-dark','aria-pressed','true');
  assert.match(await by('set-dnd-btn').innerText(),/On$/);
  return {theme:'dark',dnd:true,reloaded:true};
 },
 'J-19':async({page,origin,seen,gone,focused,click,attr,by,fill,record})=>{
  await seen('prism-favorites-dock');await record('prism-favorites-dock');
  assert.equal(await page.locator('#prism-favorites-dock [id$="-profile"],#prism-favorites-dock [id$="-settings"],#prism-favorites-dock [id$="-account"]').count(),0);
  for(const name of ['profile','settings']){
   await click('noti-profile-btn');await seen('prism-profile-drawer');await record('prism-profile-drawer');
   await click('pdrawer-nav-'+name);await seen('prism-viewport-'+name);await seen('personal-subnav');await record('personal-subnav');
  }
  return {routes:['profile','settings'],duplicateLaunchers:0};
 },
};
