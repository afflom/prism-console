// The same signing journey in Chromium, on the archived 1.51.0 page. The
// disposable key is imported as non-extractable into the page's own store.
// Requests reach only the archived receiver and the in-memory ledger.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {withReleaseSigning} from '../publisher/signing-route.mjs';

export async function signingBrowser({s,h,plan,propose,origin,publisher}){
 const action=readFileSync(new URL('../publisher/signing-action.mjs',import.meta.url)),errors=[];
 const handler=publisher?.fetch??await withReleaseSigning({origin,fetch:req=>h.fetch(req),plan:Buffer.from(JSON.stringify(plan)),action});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 let countersigns=0,pauseAt=Infinity,reached;
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   await page.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url()),body=req.postDataBuffer()??undefined;
     const init={method:req.method(),headers:req.headers(),body};
     try{
       let response;
       if(url.origin==='https://rekor.sigstore.dev')response=await globalThis.fetch(url.href,{...init,body:body?.toString()});
       else if(url.origin===origin){
         if(body?.includes('mutation($p:String!,$u:String!,$d:JSON!)')&&countersigns++===pauseAt){reached();return await route.abort()}
         response=await handler(new Request(url,init));
       }else return await route.abort();
       const headers={...Object.fromEntries(response.headers),'access-control-allow-origin':'*'};
       await route.fulfill({status:response.status,headers,body:Buffer.from(await response.arrayBuffer())});
     }catch(error){if(!/closed|handled/.test(error.message))errors.push(error.message);await route.abort().catch(()=>{})}
   });
   // Initialize custody on a real, inert document from the archived origin.
   const initial=await page.goto(origin+'/brand-theme.css');
   assert.equal(initial.status(),200);
   await page.evaluate(async jwk=>{
     const pair={privateKey:await crypto.subtle.importKey('jwk',jwk,'Ed25519',false,['sign']),
       publicKey:await crypto.subtle.importKey('jwk',{kty:jwk.kty,crv:jwk.crv,x:jwk.x},'Ed25519',true,['verify'])};
     const opening=indexedDB.open('uor-identity-custody-v1',1);
     opening.onupgradeneeded=()=>opening.result.createObjectStore('keys');
     const db=await new Promise((done,fail)=>{opening.onsuccess=()=>done(opening.result);opening.onerror=()=>fail(opening.error)});
     const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
     keys.put({keyPair:pair,publicKeyRaw:jwk.x},'vault:'+jwk.x);
     keys.put([jwk.x],'vault-index');
     keys.put(jwk.x,'active-key-id');
     await new Promise(done=>{tx.oncomplete=done});
     db.close();
   },h.maintainerJwk());
   const card=page.locator('#release-signing'),status=card.getByRole('status'),sign=card.locator('button.btn-primary');
   const says=text=>status.filter({hasText:text}).waitFor({timeout:180000});
   const open=async()=>{await page.goto(origin+'/?signing='+Date.now()+'#scm');await card.waitFor()};
   const again=()=>card.getByRole('button',{name:'Check again'}).click();
   const press=async code=>{await card.locator('input').fill(code);await sign.click()};
   const files=plan.bundleSha256.slice(0,12),release=plan.groups.at(-1).releaseKappa.slice(7,19);
   const served=async(stage,source)=>assert.equal((await h.serving(stage)).source,source,stage);
   const groups=[...s.companions,s.release].map(g=>g.stagedArtifacts);

   const waiting=i=>'submit group '+i+' of '+groups.length;
   assert.ok(groups.length>1&&groups[0].length>20);
   const queued=process.argv.includes('--queued');
   const send=i=>propose(s,i===groups.length-1?'release':'file parts '+(i+1),groups[i]);
   const signed=i=>card.getByText('File group '+(i+1)+': '+groups[i].length+' of '+groups[i].length+' signed',{exact:true})
     .waitFor({timeout:180000});
   if(queued){
     // Prepare the whole handoff before the maintainer opens SCM.
     const ids=[];
     for(let i=0;i<groups.length;i++)ids.push((await send(i)).p);
     const {releaseProposals}=await h.queue();
     const statuses=ids.map(id=>releaseProposals.find(p=>p.candidateUuid===id)?.status);
     assert.equal(statuses.at(-1),'ready_to_sign');
     assert.ok(statuses.slice(0,-1).every(x=>x==='superseded'));
     await served('all groups queued','archive');
     console.log('Before opening SCM',statuses.join('/'));
     await open();
   }else{
     await open();
     await says(waiting(1));
     await send(0);
     await again();
   }
   await says('change nothing until the release is approved');
   // The page's own buttons must not reach the receiver.
   const before=h.rekorDb.size;
   await page.locator('#scm-sign-top-btn').click();
   await says('That button is off');
   const own=page.locator('#scm-proposals-list button');
   if(await own.count())await own.first().click();
   assert.equal(h.rekorDb.size,before);
   // Close the page part way and start again from the ledger.
   const paused=new Promise(done=>{reached=done});
   pauseAt=20;
   await press(files);
   await paused;
   await open();
   await card.getByText('File group 1: 20 of '+groups[0].length+' signed').waitFor({timeout:60000});
   await press(files);
   for(let i=1;i<groups.length;i++){
     if(queued)await signed(i-1);
     else{
       await says(waiting(i+1));
       await send(i);
       await again();
     }
     await says('change nothing until the release is approved');
     await press(files);
   }
   await says('All file records are signed');
   await served('before approval','archive');
   await press(release);
   await says('approved, promoted and switched on');
   await served('after switching','resolved');
   assert.equal(await page.evaluate(()=>new Promise((done,fail)=>{
     const opening=indexedDB.open('uor-identity-custody-v1',1);
     opening.onsuccess=()=>{const store=opening.result.transaction('keys').objectStore('keys'),id=store.get('active-key-id');
       id.onsuccess=()=>{const key=store.get('vault:'+id.result);key.onsuccess=()=>done(key.result.keyPair.privateKey.extractable)}};
     opening.onerror=fail;
   })),false);
   assert.deepEqual(errors,[]);
   console.log('Signing action passed in Chromium',browser.version());
 }finally{await browser.close()}
}
