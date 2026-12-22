import {expectedBundle,development} from './probe-subject.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {edgeProbe,origin} from '../verifier/transport.mjs';
const raw=fs.readFileSync('build/bundle.json'),doc=JSON.parse(raw);
const bundleSha256=createHash('sha256').update(raw).digest('hex');
assert.equal(bundleSha256,expectedBundle);
const hash=x=>'blake3:'+Buffer.from(blake3(x)).toString('hex');
const model=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
const ui=model('console-ui-model');
const probe=edgeProbe(bundleSha256);
const browser=await chromium.launch();
const observations=[];
const uri='uor://uor/context/agent-operating-context';
const errors=[];
const page=await browser.newPage({serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
page.setDefaultTimeout(5500);
const resolved=[];
await page.route('**/*',async route=>{
 const r=route.request(),u=new URL(r.url());
 if(u.origin!==origin)return route.abort();
 if(u.pathname==='/mcp'||u.pathname==='/graphql'){
   const res=await probe.fetch(u,{method:r.method(),headers:r.headers(),body:r.postData()});
   const text=await res.text(),body=JSON.parse(text);
   const resource=body.result?.structuredContent?.data?.resolveResource;
   if(resource)resolved.push(resource);
   return route.fulfill({status:res.status,contentType:'application/json',body:text});
 }
 const a=doc.assets[u.pathname==='/'?'/index.html':u.pathname];
 return a?route.fulfill({contentType:a.contentType,body:a.bodyText??Buffer.from(a.bodyBase64,'base64')}):route.fulfill({status:404,body:'{}'});
});
const by=id=>page.locator('#'+id);
const seen=async id=>by(id).waitFor({state:'visible'});
const gone=async id=>by(id).waitFor({state:'hidden'});
const focused=async id=>assert.equal(await page.evaluate(()=>document.activeElement.id),id);
const attr=async(id,name,v)=>assert.equal(await by(id).getAttribute(name),v);
let steps;
const click=async id=>{await by(id).click();steps.push(id)};
const fill=async(id,v)=>{await by(id).fill(v);steps.push(id)};
async function journey(prefix,run){
 const j=ui.userJourneys.find(j=>j.id.startsWith(prefix+'-'));
 steps=[];
 const evidence=await run();
 assert.deepEqual([...new Set(steps)].filter(x=>j.steps.includes(x)).sort(),[...j.steps].sort(),j.id);
 assert.deepEqual(errors,[],j.id);
 observations.push({id:j.id,steps,evidence});
 console.log(j.id,'observed');
}
try{
 await journey('J-01',async()=>{
  await page.goto(origin+'/#home');await seen('prism-home-panel');
  await page.keyboard.press('Tab');await focused('skip-to-main');
  await page.keyboard.press('Enter');steps.push('skip-to-main');
  await focused('main-content');
  await click('nav-home');await seen('prism-home-panel');
  assert.doesNotMatch(await by('prism-home-panel').innerText(),/\b(SCM|testnet|compiler|studio)\b/i);
  await click('noti-toggle-btn');await seen('noti-shade');await attr('noti-toggle-btn','aria-expanded','true');
  await click('noti-dismiss-btn');await gone('noti-shade');await attr('noti-toggle-btn','aria-expanded','false');
  return {focus:'main-content',visiblePanel:'prism-home-panel',notification:'closed'};
 });
 const resolve=async()=>{await fill('home-address-input',uri);await click('home-address-submit');await page.locator('#browser-stage .reader-hero').waitFor()};
 await journey('J-02',async()=>{
  await resolve();await click('browser-provenance-toggle');await seen('browser-proof-panel');
  const proof=JSON.parse(await by('browser-proof-pre').textContent());
  assert.equal(proof.uri,uri);
  const resource=resolved.find(x=>x.uri===uri);
  assert.ok(resource,'No resolved context');
  assert.deepEqual(resource,model('agent-operating-context'));
  assert.match(proof.kappa,/^blake3:[0-9a-f]{64}$/);assert.equal(proof.kappa,resource.kappa);
  await click('browser-home-btn');await seen('prism-home-panel');
  return {uri,kappa:proof.kappa};
 });
 await journey('J-18',async()=>{
  await resolve();await click('browser-view-reader');
  assert.equal(await page.locator('#browser-stage pre').count(),0);
  await click('browser-view-links');
  const refs=page.locator('#browser-stage button');
  assert.ok(await refs.count()>0);
  const link=await refs.first().textContent();
  await click('browser-view-source');
  assert.deepEqual(JSON.parse(await page.locator('#browser-stage pre').textContent()),model('agent-operating-context'));
  await click('browser-view-links');await refs.first().click();
  await page.waitForFunction(v=>document.querySelector('#browser-url-input').value!==v,uri);
  const target=await by('browser-url-input').inputValue();
  assert.ok(link.includes(target)||target.includes(link));
  await page.locator('#browser-stage .reader-hero').waitFor();
  assert.doesNotMatch(await by('browser-stage').innerText(),/ResolutionError|Unresolved/);
  return {uri,target};
 });
 await journey('J-03',async()=>{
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
 });
 const catalog=JSON.parse(doc.assets['/catalog/uor-foundation.json'].bodyText);
 const dispatch=catalog.items.find(x=>x.embeds?.some(e=>e['@type']==='PrismApp'));
 const app=dispatch.embeds.find(e=>e['@type']==='PrismApp');
 const audio=dispatch.embeds.find(e=>e['@type']==='AudioObject');
 const explorer=by('explorer-items');
 const card=name=>explorer.locator('article').filter({hasText:name});
 await journey('J-04',async()=>{
  assert.match(await explorer.innerText(),/No catalogs or streams/);
  await fill('exp-source-input','uor://uor.foundation');await click('exp-add-source-btn');
  await card(app.name).waitFor();
  await click('exp-quick-uor-btn');
  await page.waitForFunction(()=>document.querySelector('#noti-feed').children.length===2);
  await click('exp-cat-all');await card(dispatch.name).waitFor();
  await click('exp-cat-apps');await card(app.name).waitFor();
  assert.ok((await card(app.name).innerText()).includes('Apps · '+catalog.title));
  assert.equal(await card(audio.name).count(),0);
  await click('exp-cat-media');await card(audio.name).waitFor();assert.equal(await card(app.name).count(),0);
  await click('exp-cat-reading');await card(dispatch.name).waitFor();assert.equal(await card(audio.name).count(),0);
  await click('exp-cat-streams');assert.equal(await card(catalog.title).count(),1);
  return {discovered:app.uri,via:catalog.title,subscriptions:1};
 });
 await journey('J-05',async()=>{
  await click('exp-cat-apps');await card(app.name).getByText('Install to Drawer').click();
  await seen('prism-viewport-browser');await click('dock-drawer-toggle');
  assert.ok((await by('drawer-apps-grid').innerText()).includes(app.name));
  await click('drawer-pin-toggle');await click('drawer-close-btn');await click('dock-home-btn');
  for(const id of ['home-pinned-grid','dock-pinned-slot'])assert.ok((await by(id).innerText()).includes(app.name));
  await click('dock-drawer-toggle');await click('drawer-pin-toggle');await click('drawer-close-btn');
  for(const id of ['home-pinned-grid','dock-pinned-slot'])assert.ok(!(await by(id).innerText()).includes(app.name));
  await click('fav-btn-explorer');await click('exp-cat-media');
  await card(audio.name).getByText('Open Reader').click();
  const player=page.locator('#browser-stage audio');
  await player.waitFor();await player.evaluate(el=>el.play());
  await page.waitForFunction(()=>document.querySelector('#browser-stage audio')?.currentTime>0.15);
  const meta=await player.evaluate(el=>({url:el.currentSrc,duration:el.duration,title:navigator.mediaSession.metadata?.title}));
  assert.equal(meta.url,audio.contentUrl);assert.equal(meta.title,audio.name);assert.ok(meta.duration>20);
  await click('noti-toggle-btn');await click('noti-media-pause');await gone('noti-media-slot');
  assert.ok(await player.evaluate(el=>el.paused));await click('noti-dismiss-btn');
  return {app:app.uri,pinned:[true,false],...meta,paused:true,contentDigest:audio.contentDigest};
 });
 await journey('J-15',async()=>{
  await click('noti-profile-btn');await click('pdrawer-dnd-toggle');await attr('pdrawer-dnd-toggle','aria-checked','true');
  await click('pdrawer-theme-dark');await click('pdrawer-nav-settings');await seen('prism-viewport-settings');
  await attr('set-theme-dark','aria-pressed','true');assert.match(await by('set-dnd-btn').innerText(),/On$/);
  await page.reload();await seen('prism-viewport-settings');await attr('set-theme-dark','aria-pressed','true');
  assert.match(await by('set-dnd-btn').innerText(),/On$/);
  return {theme:'dark',dnd:true,reloaded:true};
 });
 await journey('J-19',async()=>{
  await seen('prism-favorites-dock');steps.push('prism-favorites-dock');
  assert.equal(await page.locator('#prism-favorites-dock [id$="-profile"],#prism-favorites-dock [id$="-settings"],#prism-favorites-dock [id$="-account"]').count(),0);
  for(const name of ['profile','settings']){
   await click('noti-profile-btn');await seen('prism-profile-drawer');steps.push('prism-profile-drawer');
   await click('pdrawer-nav-'+name);await seen('prism-viewport-'+name);await seen('personal-subnav');steps.push('personal-subnav');
  }
  return {routes:['profile','settings'],duplicateLaunchers:0};
 });
 await journey('J-06',async()=>{
  await click('set-dnd-btn');assert.match(await by('set-dnd-btn').innerText(),/Off$/);
  const measures=[];
  for(const theme of ['light','dark']){
   await click('set-theme-'+theme);await attr('set-theme-'+theme,'aria-pressed','true');
   const pairs=await page.evaluate(()=>{
    const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const style=getComputedStyle(document.documentElement);
    const luma=(...names)=>{
     for(const name of names){
      const color=style.getPropertyValue('--'+name).trim();
      if(!CSS.supports('color',color))throw Error('Missing '+name);
      ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
     }
     const channels=Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3),x=>x/255);
     const [r,g,b]=channels.map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
     return .2126*r+.7152*g+.0722*b;
    };
    return ['canvas','surface','glass','muted'].flatMap(bg=>['1','2','accent','ok','warn'].map(fg=>{
      const a=luma('bg-canvas','bg-'+bg),b=luma('ink-'+fg);
      return {bg,fg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
    }));
   });
   for(const {bg,fg,ratio} of pairs)assert.ok(ratio>=4.5,theme+' '+fg+'/'+bg+' '+ratio);
   measures.push({theme,pairs});
  }
  await click('set-contrast-btn');await click('set-motion-btn');await click('set-mute-stream-btn');
  assert.equal(await page.locator('html').getAttribute('data-motion'),'reduced');
  assert.equal(await page.locator('html').getAttribute('data-contrast'),'high');
  const before=await by('noti-feed').textContent();
  await click('fav-btn-explorer');
  async function subscribe(){
   const response=page.waitForResponse(origin+'/catalog/uor-foundation.json');
   await click('exp-quick-uor-btn');await (await response).finished();await card(catalog.title).first().waitFor();
  }
  await click('exp-cat-streams');await subscribe();assert.equal(await by('noti-feed').textContent(),before);
  await click('noti-profile-btn');await attr('pdrawer-ch-streams-toggle','aria-checked','false');
  await click('pdrawer-ch-streams-toggle');await click('pdrawer-close-btn');await subscribe();
  await page.waitForFunction(t=>document.querySelector('#noti-feed').textContent!==t,before);
  assert.ok((await by('noti-feed').textContent()).includes('Subscribed to '+catalog.title));
  return {measures,motion:'reduced',muted:[true,false]};
 });
 await journey('J-11',async()=>{
  await page.goto(origin+'/#compiler');await click('comp-run-btn');
  await page.waitForFunction(()=>document.querySelector('#comp-output').textContent.includes('bundleBlake3'),null,{timeout:development?65000:30000});
  const out=await by('comp-output').textContent(),receipt=JSON.parse(out);
  assert.equal(receipt.bundleBlake3,hash(raw));assert.equal(receipt.bundleBytes,raw.length);
  assert.equal(receipt.source,doc.manifest.sourceBlake3);
  assert.equal(receipt.uorKernelBundle.blake3,hash(Buffer.from(doc.wasmBase64,'base64')));
  await click('comp-copy-btn');
  await page.waitForFunction(()=>document.querySelector('#comp-output').textContent.startsWith('Copied '));
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),out);
  return {bundle:receipt.bundleBlake3,source:receipt.source,clipboard:hash(Buffer.from(out))};
 });
 fs.writeFileSync('build/navigation-report.json',JSON.stringify({bundleSha256,observations,errors},null,2));
}finally{await browser.close();probe.close()}
