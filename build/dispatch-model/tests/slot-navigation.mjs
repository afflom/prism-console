import {offlineCase} from './offline-case.mjs';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {navigationCases} from './navigation-cases.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';

export const navigationIds=['J-09-pwa-offline-sovereignty','J-01-cold-home-boot','J-02-address-bar-resolve','J-03-hiding-app-drawer',
 'J-04-explorer-zero-default-discovery','J-05-install-and-pin-favorites','J-06-media-playback-light-dark-a11y',
 'J-11-in-prism-compiler','J-18-semantic-browser-rendering',
 'J-15-profile-drawer-quick-controls','J-19-no-redundant-launcher-chrome'];

export async function slotNavigation({bundleBytes,origin,installation,files,engine}){
 assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bundleBytes));
 const store={writeCanonical:value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);return {hash,bytes};
 }};
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   assert.equal(engine,'Chromium '+browser.version());
   const rows=[];
   for(const id of navigationIds){
     const spec=journeySpec(bundleBytes,id),prefix=id.slice(0,4);
     const inspect=async()=>{
       const rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
       const offline=prefix==='J-09';
       // Only HTTPS triggers the packaged controller's registration path.
       // Relay that isolated model origin exclusively to the loopback slot.
       const site=offline?'https://bridge.test':origin;
       let disconnected=false;
       const context=await browser.newContext({serviceWorkers:offline?'allow':'block',permissions:['clipboard-read','clipboard-write']});
       try{
         const page=await context.newPage(),errors=[];
         page.setDefaultTimeout(8000);
         page.on('console',m=>{if(m.type()==='error'&&!disconnected)errors.push(m.text())});
         await context.route('**/*',async route=>{
           if(disconnected)return route.abort('internetdisconnected');
           const url=new URL(route.request().url());
           if(offline){
             if(url.origin!==site)return route.abort();
             const response=await route.fetch({url:origin+url.pathname+url.search,maxRedirects:0});
             return route.fulfill({response});
           }
           if(url.origin===origin)return route.continue();
           if(url.href!=='https://prism.uor.foundation/media/layers.mp3')return route.abort();
           // The catalog uses an absolute URL. Serve only this slot's exact audio.
           const response=await context.request.get(origin+url.pathname,{maxRedirects:0});
           assert.equal(response.status(),200);
           const bytes=await response.body();
           const asset=JSON.parse(bundleBytes).assets[url.pathname];
           assert.ok(bytes.equals(Buffer.from(asset.bodyBase64,'base64')));
           await route.fulfill({body:bytes,contentType:asset.contentType});
         });
         await rec.attachPage(page,site);
         if(offline){
           const {installed,views,after}=await offlineCase(page,context,site,()=>{disconnected=true});
           assert.equal(installed.worker,site+'/sw.js');
           assert.deepEqual(errors,[]);
           await rec.flush();
           return {rec,observed:{views,after,paths:installed.paths}};
         }
         if(prefix!=='J-01')await page.goto(origin+'/#home');
         const by=id=>page.locator('#'+id);
         const doc=JSON.parse(bundleBytes);
         const catalog=JSON.parse(doc.assets['/catalog/uor-foundation.json'].bodyText);
         const dispatch=catalog.items.find(x=>x.embeds?.some(e=>e['@type']==='PrismApp'));
         const app=dispatch.embeds.find(e=>e['@type']==='PrismApp');
         const audio=dispatch.embeds.find(e=>e['@type']==='AudioObject');
         const explorer=by('explorer-items'),uri='uor://uor/context/agent-operating-context',resolved=[];
         const args={page,origin,by,uri,resolved,doc,raw:bundleBytes,development:true,
           hash:x=>'blake3:'+Buffer.from(blake3(x)).toString('hex'),
           model:name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText),
           resolve:async()=>{
             const request=page.waitForResponse(async response=>{
               if(!['/mcp','/graphql'].includes(new URL(response.url()).pathname))return false;
               const body=await response.json();
               const value=(body.result?.structuredContent??body).data?.resolveResource;
               if(value?.uri!==uri)return false;
               resolved.push(value);return true;
             });
             await by('home-address-input').fill(uri);
             await by('home-address-submit').click();
             await request;
             await page.locator('#browser-stage .reader-hero').waitFor();
           },
           explorer,catalog,dispatch,app,audio,card:name=>explorer.locator('article').filter({hasText:name}),
           seen:id=>by(id).waitFor({state:'visible'}),gone:id=>by(id).waitFor({state:'hidden'}),
           focused:async id=>assert.equal(await page.evaluate(()=>document.activeElement.id),id),
           attr:async(id,name,value)=>assert.equal(await by(id).getAttribute(name),value),
           click:id=>by(id).click(),fill:(id,value)=>by(id).fill(value),
           record:id=>id==='skip-to-main'?undefined:rec.observeView(page,origin,id)};
         if(['J-04','J-05','J-06'].includes(prefix))await args.click('fav-btn-explorer');
         if(['J-05','J-06'].includes(prefix))await navigationCases['J-04'](args);
         if(prefix==='J-06')await navigationCases['J-15'](args);
         const observed=await navigationCases[prefix](args);
         // Static UI actions may issue no RPC. Read this same slot through the page before sealing.
         const data=await page.evaluate(async()=>{
           const r=await fetch("/graphql",{method:"POST",headers:{"content-type":"application/json"},
             body:JSON.stringify({query:"{ workspace { version revision } }",variables:{}})});
           if(!r.ok)throw Error("Workspace HTTP "+r.status);
           return r.json();
         });
         assert.ok(data.data?.workspace?.version);
         await rec.flush();
         assert.deepEqual(errors,[],id+' console errors '+JSON.stringify(errors));
         if(prefix==="J-01")Object.assign(observed,{consoleErrors:errors.length,developerClutter:0});
         if(prefix==="J-03")observed.restored=true;
         if(prefix==="J-18")Object.assign(observed,{defaultJson:false,sourceMatches:true});
         return {rec,observed};
       }finally{await context.close()}
     };
     const action=await inspect(),readback=await inspect();
     assert.deepEqual(readback.observed,action.observed);
     rows.push(sealJourneyObservation({store,subject,spec,sessionRec:action.rec,readbackRec:readback.rec,observed:action.observed}).row);
     console.log(id,'verified in two contexts');
   }
   return rows;
 }finally{await browser.close()}
}
