// Observe the two disposable Studio proposals. An empty filter is the only
// state in which this test presses the signing control. Never submit a signature.
import {browserTransport} from './installed-browser.mjs';
import assert from 'node:assert/strict';
import {createSessionRecorder,journeySpec,sealJourneyObservation} from '../verifier/browser-capture.mjs';

export async function slotQueue({browser,first,second,fixtureKey,store,subject,bundleBytes,origin,enroll,installation,gateway}){
 const transport=gateway?browserTransport({origin,installation,gateway}):null;
 if(!gateway)assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 const spec=journeySpec(bundleBytes,'J-10-install-scm-stakeholder-app');
 const doc=JSON.parse(bundleBytes);
 const feed=JSON.parse(doc.assets['/catalog/uor-foundation.json'].bodyText);
 const app=feed.items.find(x=>x.route==='#scm');
 const inspect=async n=>{
   const ctx=await browser.newContext({serviceWorkers:'block'});
   try{
     const page=await ctx.newPage(),rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
     const by=id=>page.locator('#'+id),errors=[],attempts=[];
     page.on('pageerror',e=>errors.push(e.message));
     await page.route('**/*',route=>{
       const req=route.request(),url=new URL(req.url());
       if(url.origin!==origin)return route.abort();
       if(/submitReleaseSignature|releaseSigningPayloads|preparePromotionStatement/.test(req.postData()??'')){
         attempts.push(url.pathname);
         return route.abort();
       }
       return transport?transport.route(route):route.continue();
     });
     await rec.attachPage(page,origin);
     await page.goto(origin+'/mcp-manifest.json');
     const name='queue-reviewer-'+n;
     await enroll(name,await fixtureKey(page,name));
     await page.goto(origin+'/#explorer');
     await page.waitForFunction(name=>document.getElementById('noti-custody-text').textContent.includes(name),name);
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
       },ids,{timeout:12000});
       orders.push(ids.map(id=>id===first?'first':'second'));
     }
     await expectRows(second,first);
     await by('scm-sort').selectOption('oldest');
     await expectRows(first,second);
     await by('scm-search').fill(first);
     await expectRows(first);
     await by('scm-search').fill('no matching disposable proposal');
     await expectRows();
     await by('scm-sign-top-btn').click();
     await by('scm-sign-status').getByText('No eligible ready_to_sign proposal in queue.',{exact:true}).waitFor();
     await by('scm-search').fill('');
     await expectRows(first,second);
     await rec.flush();
     assert.deepEqual(errors,[]);
     assert.deepEqual(attempts,[]);
     return {rec,observed:{installed:app.name,orders,emptyRefused:true,signRequests:attempts.length}};
   }finally{await ctx.close()}
 };
 const initial=await inspect(1),again=await inspect(2);
 assert.deepEqual(initial.observed,again.observed);
 return sealJourneyObservation({store,subject,spec,sessionRec:initial.rec,readbackRec:again.rec,observed:initial.observed}).row;
}
