import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';

// Only capture public credential responses in a disposable browser.
function capture(){
 const b64=data=>btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
 window.eventsObserved=[];
 let last;
 for(const op of ['create','get']){
   const real=navigator.credentials[op].bind(navigator.credentials);
   navigator.credentials[op]=async options=>{
     const mode=window.deviceFault,p=options.publicKey;
     if(mode==='cancel')throw new DOMException('Cancelled','NotAllowedError');
     if(mode==='replay')return last;
     const c=await real(options),r=c.response;
     if(mode){
       const response={clientDataJSON:r.clientDataJSON.slice(0),authenticatorData:r.authenticatorData.slice(0),signature:r.signature.slice(0),userHandle:r.userHandle};
       const bytes=new Uint8Array(response.authenticatorData);
       if(mode==='signature')new Uint8Array(response.signature)[response.signature.byteLength-1]^=1;
       if(mode==='encoding')new Uint8Array(response.signature)[0]=1;
       if(mode==='origin'){
         const client=JSON.parse(new TextDecoder().decode(response.clientDataJSON));
         response.clientDataJSON=new TextEncoder().encode(JSON.stringify({...client,origin:'https://example.test'})).buffer;
       }
       if(mode==='rp')bytes[0]^=1;
       if(mode==='up')bytes[32]&=254;
       if(mode==='uv')bytes[32]&=251;
       if(mode==='counter')bytes.fill(0,33,37);
       if(mode==='user')response.userHandle=new ArrayBuffer(32);
       return {id:c.id,type:c.type,rawId:c.rawId,response};
     }
     const entry={op,id:c.id,type:c.type,challenge:b64(p.challenge),client:b64(r.clientDataJSON)};
     if(op==='create')Object.assign(entry,{rp:p.rp.id,user:b64(p.user.id),algorithm:r.getPublicKeyAlgorithm(),verification:p.authenticatorSelection.userVerification,
       spki:b64(r.getPublicKey()),attestation:b64(r.attestationObject),data:b64(r.getAuthenticatorData())});
     else{
       last=c;
       Object.assign(entry,{rp:p.rpId,allowed:p.allowCredentials.map(row=>b64(row.id)),verification:p.userVerification,
         data:b64(r.authenticatorData),signature:b64(r.signature),user:r.userHandle?b64(r.userHandle):null});
     }
     window.eventsObserved.push(entry);
     return c;
   };
 }
}
export async function deviceCheck({page,by,detail,subject,before,bundleSha256}){
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('WebAuthn.enable');
 await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 await page.addInitScript(capture);await page.evaluate(capture);
 const user=createHash('sha256').update(JSON.stringify(['prism.passkey.v1',subject,before.publicKeyRaw])).digest('base64url');
 const read=()=>page.evaluate(slot=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('uor-identity-custody-v1',1);
   open.onsuccess=()=>{
     const req=open.result.transaction('keys').objectStore('keys').get(slot);
     req.onsuccess=()=>{open.result.close();resolve(req.result)};
     req.onerror=reject;
   };open.onerror=reject;
 }),'device-check:'+user);
 const click=async (action,expected,mode='')=>{
   await page.evaluate(f=>{window.deviceFault=f;document.getElementById('prof-passkey-status').textContent=''},mode);
   await by('prof-passkey-'+action).click();
   await page.waitForFunction(()=>{const t=document.querySelector('#prof-passkey-status').textContent;return t&&!t.startsWith('Waiting')});
   assert.equal(await by('prof-passkey-status').textContent(),expected,mode||action);
 };
 assert.equal(await read(),undefined);
 await click('verify','Register a passkey on this device first.');
 await click('register','Passkey request cancelled or unavailable.','cancel');
 assert.equal(await read(),undefined);
 await click('register','Passkey registered and verified on this device.');
 await click('register','A local passkey already exists. Choose Verify passkey.');
 const records=[await read()],events=await page.evaluate(()=>window.eventsObserved);
 await page.reload();
 await page.waitForFunction(()=>!!document.getElementById('prof-bio-input').value);
 if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();
 assert.deepEqual(await read(),records[0]);
 await click('verify','Passkey verified on this device.');
 events.push(...await page.evaluate(()=>window.eventsObserved));records.push(await read());
 assert.ok(records[1].count>records[0].count);
 const rejected=[];
 const flags='Authenticator or user verification failed.';
 for(const [fault,reason] of Object.entries({replay:'Invalid passkey challenge or origin.',origin:'Invalid passkey challenge or origin.',rp:flags,up:flags,uv:flags,
     counter:'Passkey counter did not advance.',user:'Passkey does not belong to this account.',signature:'Passkey signature failed.',encoding:'Invalid authenticator signature encoding.',cancel:'Passkey request cancelled or unavailable.'})){
   await click('verify',reason,fault);
   assert.deepEqual(await read(),records[1]);
   rejected.push(fault);
 }
 assert.equal(events.length,3);
 const report={scope:'Disposable Chromium CTAP2 authenticator with local account binding',bundleSha256,user,events,records,rejected};
 const serialized=JSON.stringify(report,null,2);
 for(const value of [subject,before.publicKeyRaw])assert.ok(!serialized.includes(value));
 fs.writeFileSync('build/passkey-report.json',serialized);
 console.log('Local passkey verified after reload. Rejected ten assertion faults without changing the stored binding.');
}
