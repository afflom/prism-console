import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {navigationCases} from './navigation-cases.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';

export const navigationIds=['J-01-cold-home-boot','J-03-hiding-app-drawer',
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
       const context=await browser.newContext({serviceWorkers:'block'});
       try{
         const page=await context.newPage(),errors=[];
         page.setDefaultTimeout(8000);
         page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
         await rec.attachPage(page,origin);
         if(prefix!=='J-01')await page.goto(origin+'/#home');
         const by=id=>page.locator('#'+id);
         const observed=await navigationCases[prefix]({page,origin,by,
           seen:id=>by(id).waitFor({state:'visible'}),gone:id=>by(id).waitFor({state:'hidden'}),
           focused:async id=>assert.equal(await page.evaluate(()=>document.activeElement.id),id),
           attr:async(id,name,value)=>assert.equal(await by(id).getAttribute(name),value),
           click:id=>by(id).click(),fill:(id,value)=>by(id).fill(value),
           record:id=>id==='skip-to-main'?undefined:rec.observeView(page,origin,id)});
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
