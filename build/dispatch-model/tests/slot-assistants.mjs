// Disposable delegated contributors. Private keys, authorization headers and
// exported account contents stay within this temporary browser run.
import {memberTransport} from './installed-browser.mjs';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';

export async function slotAssistants({bundleBytes,installation,origin,memberDir,memberHandle,gateway,restart,files,engine}){
 const transport=memberTransport({origin,installation,gateway});
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bundleBytes));
 const store={writeCanonical:value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);return {hash,bytes};
 }};
 const rows=[];
 for(const id of ['J-08-agent-delegation-settings','J-16-account-custody-and-assistants']){
   const spec=journeySpec(bundleBytes,id),account=id.startsWith('J-16');
   const agent=generateKeyPairSync('ed25519'),publicKeyRaw=agent.publicKey.export({format:'jwk'}).x;
   const alias=account?'vault-helper':'profile-helper',owner='uor://'+memberHandle;
   const authorize=()=>{
     const message='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw,...(gateway?{aud:origin+'/mcp'}:{}),iat:Math.floor(Date.now()/1000)})).toString('base64url');
     return 'Bearer '+message+'.'+sign(null,Buffer.from(message),agent.privateKey).toString('base64url');
   };
   const granted=async(page,rec,expected)=>{
     const authorization=authorize();
     const response=await transport.post(page,{headers:{authorization},data:{
       jsonrpc:'2.0',id:8,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ whoAmI userAgents }'}}}});
     rec.observeHeaders(new Headers(response.headers()));
     assert.equal(response.status(),expected?200:401);
     if(!expected)return;
     const {data}=(await response.json()).result.structuredContent;
     assert.ok(data.whoAmI.uri===owner+'/agents/'+alias);
     const binding=data.userAgents.agents.find(a=>a.agentPublicKeyRaw===publicKeyRaw);
     assert.equal(binding?.role,'contributor');
     assert.equal(binding.agentAlias,alias);
   };
   async function inspect(write){
     const rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
     const ctx=await chromium.launchPersistentContext(memberDir,{executablePath:process.env.CHROMIUM,serviceWorkers:'block'});
     try{
       assert.equal(engine,'Chromium '+ctx.browser().version());
       const page=await ctx.newPage(),by=id=>page.locator('#'+id);
       if(gateway)await page.route('**/*',transport.route);
       page.setDefaultTimeout(15000);
       await rec.attachPage(page,origin);
       await page.goto(origin+'/#home');
       await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),memberHandle);
       await by('noti-profile-btn').click();
       await by('pdrawer-nav-account').click();
       await by('acct-vault-list').getByText(/Active/).waitFor();
       await rec.observeView(page,origin,'acct-vault-list');
       const vault=()=>page.evaluate(async()=>{
         const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('uor-identity-custody-v1');r.onsuccess=()=>resolve(r.result);r.onerror=reject});
         try{
           const get=k=>new Promise((resolve,reject)=>{const r=db.transaction('keys').objectStore('keys').get(k);r.onsuccess=()=>resolve(r.result);r.onerror=reject});
           const keys=[];
           for(const id of await get('vault-index')){
             const v=await get('vault:'+id);
             if(v.keyPair.privateKey.type==='private'&&v.keyPair.privateKey.algorithm.name==='Ed25519')keys.push(v.publicKeyRaw);
           }
           return keys;
         }finally{db.close()}
       });
       const before=await vault();
       assert.equal(before.length,1);
       const details=page.locator('details:has(#set-agent-alias-input)');
       if(!await details.evaluate(e=>e.open))await details.locator('summary').first().click();
       if(write){
         await granted(page,rec,false);
         await by('set-agent-alias-input').fill(alias);
         await by('set-agent-pk-input').fill(publicKeyRaw);
         await by('set-agent-role-select').selectOption('contributor');
         await by('set-agent-delegate-btn').click();
       }
       const list=by('acct-agents-list');
       await list.getByText(alias).waitFor();
       await granted(page,rec,true);
       if(account){
         const download=page.waitForEvent('download');
         await by('acct-export-btn').click();
         const file=await download;
         try{
           const copy=JSON.parse(readFileSync(await file.path()));
           assert.deepEqual(Object.keys(copy).sort(),['exportedAt','profile','publicKeyRaw','subject']);
           assert.ok(copy.subject===owner&&copy.publicKeyRaw===before[0]);
           assert.ok(copy.profile.avatarDataUrl?.startsWith('data:image/webp')&&copy.profile.contacts.includes('uor://contact-example'));
         }finally{await file.delete()}
       }
       if(!write){
         if(!account){
           const {slotIsolation}=await import('./slot-isolation.mjs');
           rows.push(await slotIsolation({origin,installation,gateway,subject,bundleBytes,store,engine,authorize,granted,
             privateValues:[memberHandle,owner,before[0],publicKeyRaw]}));
         }
         await list.getByRole('button',{name:'Revoke'}).click();
         await list.getByText(alias).waitFor({state:'detached'});
         await granted(page,rec,false);
       }
       assert.ok(canonical(before)===canonical(await vault()));
       await rec.flush();
       return {rec,owner:sha(before[0])};
     }finally{await ctx.close()}
   }
   const action=await inspect(true);
   await restart();
   const readback=await inspect(false);
   assert.equal(action.owner,readback.owner);
   const observed={role:'contributor',before:401,delegated:200,reopened:200,revoked:401,
     ...(account?{vaultPreserved:true,exported:['exportedAt','profile','publicKeyRaw','subject'],sameOwner:true}:{})};
   rows.push(sealJourneyObservation({store,subject,spec,sessionRec:action.rec,readbackRec:readback.rec,observed}).row);
   console.log(id,'verified delegation, restart and revocation');
 }
 return rows;
}
