// Disposable only. Browser custody stays in the freshly enrolled profile.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
import {writeFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewVerifiedPackageAccess} from '../verifier/founding-access.mjs';
import {sha256Hex,assertRedacted,keyFingerprint} from '../verifier/foundation-membership.mjs';

export async function retainedAccess(directory,exercise){
 const [output]=process.argv.slice(3);
 assert.ok(output);
 const {withApprovedMember}=await import('./on-demand-member.mjs');
 let result;
 const root=resolve(import.meta.dirname,'..');
 await withApprovedMember(root,root,null,{
  issuedCertificates:directory.issuedCertificates,
  async governance(slot,enrolled,approve){
   const {origin,model,pins,memberProfile,workspace}=slot;
   const member=enrolled.browser.find(b=>b.finish==='click');
   const subject='uor://'+member.handle;
   const file=join(workspace,'ledger.sqlite');
   const db=new DatabaseSync(file,{readOnly:true});
   const {openStorage}=await import(join(slot.packageDirectory,'storage.mjs'));
   const storage=openStorage(file,pins.ledgerSha256);
   const capturedPosts={get length(){return db.prepare('SELECT COUNT(*) AS n FROM entries').get().n}};
   let context,page,proof;
   const owner={subject};
   async function reopen(){
     context=await chromium.launchPersistentContext(memberProfile,{serviceWorkers:'block',executablePath:process.env.CHROMIUM});
     page=context.pages()[0]??await context.newPage();
     await page.goto(origin+'/#home');
     await page.waitForFunction(s=>document.getElementById('noti-custody-text')?.textContent.includes(s),subject);
     const holder=await page.evaluateHandle(async s=>{
       const db=await new Promise((ok,fail)=>{
         const req=indexedDB.open('uor-identity-custody-v1');
         req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
       });
       const read=k=>new Promise((ok,fail)=>{
         const req=db.transaction('keys').objectStore('keys').get(k);
         req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
       });
       for(const x of await read('vault-index')){
         if((await read('vault-issuance:'+x))?.certificate?.subject!==s)continue;
         const {keyPair}=await read('vault:'+x);
         db.close();
         if(keyPair.privateKey.extractable)throw Error('Expected browser custody');
         return {pub:x,sign:async data=>{
           const sig=await crypto.subtle.sign('Ed25519',keyPair.privateKey,Uint8Array.from(atob(data),c=>c.charCodeAt(0)));
           return btoa(String.fromCharCode(...new Uint8Array(sig)));
         }};
       }
     },subject);
     owner.pub=await holder.evaluate(x=>x.pub);
     assert.equal(keyFingerprint(owner.pub),member.keyFingerprint);
     owner.sign=async data=>{
       assert.equal(new URL(page.url()).origin,origin);
       return holder.evaluate((x,bytes)=>x.sign(bytes),data);
     };
     const claim='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:owner.pub,iat:Math.floor(Date.now()/1000)})).toString('base64url');
     owner.bearer='Bearer '+claim+'.'+Buffer.from(await owner.sign(Buffer.from(claim).toString('base64')),'base64').toString('base64url');
   }
   try{
    await reopen();
    const checked=async req=>{
      const url=new URL(req.url);
      assert.equal(url.origin,origin);
      const resp=await slot.fetch(new Request(model.origin+url.pathname+url.search,req));
      if(url.pathname==='/mcp')assert.equal(resp.headers.get('x-prism-ledger'),pins.ledgerSha256);
      return resp;
    };
    await exercise({owner,origin,restart:()=>slot.restart(),endpoint:model.origin+'/mcp',image:slot.image,capturedPosts,checked,memberProfile,
     isolated:{workspaceLedger:storage.service,ledgerId:pins.ledgerSha256},
     reopen,async closeProfile(){await context.close()},
     async approve(){
       await context.close();
       proof=await approve();
       await reopen();
       return {receipt:proof.receipt,directory:slot.gateway.directory};
     },
     directoryDigest:()=>sha256Hex(canonical(slot.gateway.directory)),
     founders(observations){
       assertRedacted(JSON.stringify(observations));
       result={scope:'disposable-loopback',imageSha256:slot.imageSha256,observations};
     },
     finish(report){
       const {trust,signature}=proof;
       const {imageSha256:bundleSha256,kernelSha256,receiptSha256:installationSha256,ledgerSha256,slotSha256}=trust.verifiedPackage;
       const header={bundleSha256,kernelSha256,installationSha256,ledgerSha256,slotSha256};
       report.installation={...header,hostedInstallation:true};
       report.scope='isolated-publisher-testnet';
       report.limits=['Disposable on-demand Testnet at a reserved origin via loopback.',
         'The isolated steward alias is exercised by a generated Testnet key. No human signed this approval.',
         'The two graph releases affect only this temporary ledger. No stable release or production membership change.'];
       const r1=report.governedRights.r1;
       r1.console.engine=r1.approvedBy.via='Chromium publisher Testnet';
       for(const [which,slotOpened] of [['before','initial'],['after','reopened']]){
         const {session}=proof[which];
         report.directoryApproval[which]={...header,...session,slotOpened,sessionSha256:sha256Hex(canonical(session))};
       }
       const reportBytes=Buffer.from(canonical(report));
       assertRedacted(reportBytes.toString());
       assert.ok(!reportBytes.includes(member.handle)&&!reportBytes.includes(owner.pub));
       const reportSha256=sha256Hex(reportBytes);
       const summary=reviewVerifiedPackageAccess({installationBytes:slot.receipt,reportBytes,signature},{...trust,reportSha256});
       result={scope:'disposable-loopback',authority:'Disposable Testnet socket steward',reportSha256,summary,report};
     }
    });
   }finally{await context?.close();await storage.close();db.close()}
  }
 });
 assert.ok(result);
 writeFileSync(output,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log('Verified same-account access on retired disposable workspace');
}
