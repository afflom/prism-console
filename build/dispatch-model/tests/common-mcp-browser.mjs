// Real Chromium verification of the two browser direct Bearer uor1. signers
// (controller[4] buildBearer and accountControl.flows.signQuery) against two
// bound private MCP slots sharing the same enrolled Ed25519 account key.
// Also verifies cross-installation refusal of real Chromium headers and the
// negative control on common-mcp.json (897b1e4c), whose unaudienced signer is
// refused with 401 by bound slots.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {fixtureDirectory} from './runtime.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {testAuthorities} from './identity-peers.mjs';
import {initialize} from '../publisher/storage.mjs';
import {openCommonSlot} from '../publisher/common-slot.mjs';
import {providerTarget} from './provider-target.mjs';

const checkpoint=process.argv.includes('--checkpoint');
const CONTROL_SHA256=checkpoint?'d31e8ed86d439b8e29e2ce4fe11b0f8207dc9f78332444bc9f915210af57e2ba':'897b1e4c177601c81b9d38c9b7f1f49302139c01afbc117a44263599e259e15f';
const BROWSER_SHA256=checkpoint?'07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416':'4030e4338042b4f491269e5609ce2d07e8652c9bf9672d4a0892c3f55c86d3ec';
const browserFile=checkpoint?'build/checkpoint-mcp-browser.json':'build/common-mcp-browser.json';
const controlFile=checkpoint?'build/checkpoint-mcp.json':'build/common-mcp.json';
const stable='https://prism.uor.foundation';
const sha=b=>createHash('sha256').update(b).digest('hex');

const browserBytes=readFileSync(browserFile);
assert.equal(sha(browserBytes),BROWSER_SHA256,'Unexpected '+browserFile+' digest');
const serverBytes=readFileSync(controlFile);
assert.equal(sha(serverBytes),CONTROL_SHA256,'Unexpected '+controlFile+' digest');

function decodeBearerClaims(header){
 assert.ok(header&&header.startsWith('Bearer uor1.'),'Expected Bearer uor1. header');
 const parts=header.slice('Bearer '.length).split('.');
 assert.equal(parts.length,3,'Expected 3-segment direct Bearer uor1. token');
 return JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
}

function assertWwwAuth(res,origin){
 assert.equal(res.status,401);
 const header=res.headers.get('www-authenticate')??'';
 assert.ok(header.includes(origin+'/.well-known/oauth-protected-resource/mcp'),
   'Expected slot WWW-Authenticate metadata for '+origin+', got: '+header);
 assert.ok(!header.includes(stable),'Stable URL leaked in WWW-Authenticate: '+header);
}

function mcpCall(name,args={}){
 return JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}});
}

async function seedCustody(page,account){
 await page.evaluate(async({subject,publicKeyRaw,publicJwk,privateJwk})=>{
   const keyPair={
     publicKey:await crypto.subtle.importKey('jwk',publicJwk,'Ed25519',true,['verify']),
     privateKey:await crypto.subtle.importKey('jwk',privateJwk,'Ed25519',false,['sign'])
   };
   const db=await new Promise((ok,fail)=>{
     const r=indexedDB.open('uor-identity-custody-v1',1);
     r.onsuccess=()=>ok(r.result);r.onerror=fail;
   });
   const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   keys.put({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
   keys.put([publicKeyRaw],'vault-index');
   keys.put({certificate:{subject,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
   await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onerror=fail});
   db.close();
 },{
   subject:account.sub,
   publicKeyRaw:account.publicKeyRaw,
   publicJwk:account.publicKey.export({format:'jwk'}),
   privateJwk:account.privateKey.export({format:'jwk'})
 });
}

async function enrollAccount(slot,origin,account){
 const gql=async(query,variables={})=>{
   const res=await slot.fetch(new Request(origin+'/mcp',{
     method:'POST',
     headers:{'content-type':'application/json'},
     body:mcpCall('execute_graphql',{query,variables})
   }));
   assert.equal(res.status,200);
   const body=await res.json();
   const sc=body.result?.structuredContent;
   assert.ok(sc?.data&&!sc.errors,JSON.stringify(sc?.errors??sc?.code));
   return sc.data;
 };
 const {prepareAccountEnrollmentStatement:p}=await gql(
   'query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',
   {h:account.handle,pk:account.publicKeyRaw}
 );
 const envelope={
   payloadType:p.payloadType,
   payloadBase64:p.payloadBase64,
   publicKeyRaw:account.publicKeyRaw,
   signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),account.privateKey).toString('base64')
 };
 const {registerUserAccount}=await gql(
   'mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',
   {d:envelope}
 );
 assert.equal(registerUserAccount.enrolled,true);
 assert.equal(registerUserAccount.subject,account.sub);
}

const folder=mkdtempSync(join(tmpdir(),'common-mcp-browser-'));
const opened=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const {model,keys}=await disposableIssuer();
 const origins=[model.origin,'https://second.test'];
 const accountPair=generateKeyPairSync('ed25519');
 const sharedAccount={
   handle:'fixture-holder',
   sub:'uor://fixture-holder',
   publicKeyRaw:accountPair.publicKey.export({format:'jwk'}).x,
   publicKey:accountPair.publicKey,
   privateKey:accountPair.privateKey
 };
 const directory=fixtureDirectory({subject:sharedAccount.sub,publicKey:{raw:sharedAccount.publicKeyRaw},role:'contributor'});

 const openBound=async(slotBytes,slotPin,origin,name)=>{
   const modelBytes=Buffer.from(JSON.stringify(model).replaceAll(model.origin,origin));
   const ledgerSha256=randomBytes(32).toString('hex'),database=join(folder,name);
   initialize(database,ledgerSha256);
   const {binding:identityPeer}=testAuthorities({subject:sharedAccount.sub,key:sharedAccount.publicKeyRaw});
   const mcpKeyPair=generateKeyPairSync('ed25519');
   const mcpJwk={...mcpKeyPair.publicKey.export({format:'jwk'}),kid:'mcp-'+name};
   const authorization={
     origin,
     clientId:origin+'/oauth/client-metadata.json',
     resource:origin+'/mcp',
     redirectUri:origin+'/oauth/callback',
     key:mcpJwk
   };
   const slot=await openCommonSlot({
     origin,modelBytes,modelSha256:sha(modelBytes),bytes:slotBytes,imageSha256:slotPin,
     ledgerSha256,database,directory,identityPeer,openid:{keys},authorization
   });
   opened.push(slot);
   await enrollAccount(slot,origin,sharedAccount);
   return {origin,slot,ledgerSha256,imageSha256:slotPin,mcpJwk};
 };

 const runBrowserOnSlot=async(entry,{runAccount=true}={})=>{
   const {origin,slot,ledgerSha256,imageSha256}=entry;
   const records=[],errors=[];
   const page=await browser.newPage({serviceWorkers:'block'});
   page.setDefaultTimeout(30000);
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
     const req=route.request();
     if(new URL(req.url()).origin!==origin)return route.abort();
     try{
       const outgoing=new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postDataBuffer()});
       const res=await slot.fetch(outgoing);
       const body=Buffer.from(await res.arrayBuffer());
       if(new URL(req.url()).pathname==='/mcp'&&req.headers().authorization){
         let parsed=null;
         try{parsed=JSON.parse(body.toString('utf8'))}catch{}
         records.push({
           authorization:req.headers().authorization,
           claims:decodeBearerClaims(req.headers().authorization),
           status:res.status,
           installation:res.headers.get('x-prism-installation'),
           ledger:res.headers.get('x-prism-ledger'),
           wwwAuth:res.headers.get('www-authenticate')??'',
           requestBody:req.postData()??'',
           responseData:parsed?.result?.structuredContent?.data??null
         });
       }
       await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body});
     }catch(e){
       errors.push(e.message);
       await route.abort();
     }
   });
   try{
     await page.goto(origin+'/#scm');
     await seedCustody(page,sharedAccount);
     await page.reload();
     await page.waitForFunction(()=>document.getElementById('noti-custody-text')?.textContent?.includes('fixture-holder'),null,{timeout:15000});
     await page.locator('#scm-drafts-refresh-btn').click();
     await page.waitForTimeout(1500);

     const managerRecs=records.filter(r=>r.claims.publicKeyRaw===sharedAccount.publicKeyRaw&&r.requestBody.includes('workspaceDrafts'));
     assert.ok(managerRecs.length>=1,'Expected manager workspaceDrafts /mcp request on '+origin);
     const managerRec=managerRecs[0];

     let accountRec=null,accountOutput='';
     if(runAccount){
       await page.goto(origin+'/#onboarding');
       await page.waitForFunction(()=>document.getElementById('noti-custody-text')?.textContent?.includes('fixture-holder'),null,{timeout:15000});
       // Advance to onboarding step 4 (assistant connect) where #onb-test-agent-btn lives.
       const visible=await page.locator('#onb-test-agent-btn').isVisible();
       if(!visible){
         const btn4=page.locator('[data-onb-step="4"]');
         if(await btn4.count())await btn4.first().click();
         else await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));
         if(!await page.locator('#onb-test-agent-btn').isVisible()){
           await page.evaluate(()=>{
             for(const id of ['onb-panel-1','onb-panel-2','onb-panel-3']){
               const n=document.getElementById(id);if(n)n.hidden=true;
             }
             const p4=document.getElementById('onb-panel-4');if(p4)p4.hidden=false;
           });
         }
       }
       await page.locator('#onb-test-agent-btn').click();
       await page.waitForFunction(()=>{
         const t=document.getElementById('onb-agent-out')?.textContent??'';
         return t.length>0&&!t.includes('Testing a temporary contributor');
       },null,{timeout:20000});
       accountOutput=await page.locator('#onb-agent-out').textContent();
       const tempRecs=records.filter(r=>r.claims.publicKeyRaw!==sharedAccount.publicKeyRaw);
       assert.ok(tempRecs.length>=1,'Expected temporary assistant signQuery /mcp request on '+origin+'; output='+accountOutput);
       accountRec=tempRecs[0];
     }

     assert.deepEqual(errors,[],'Page errors on '+origin+': '+JSON.stringify(errors));
     return {origin,ledgerSha256,imageSha256,managerRec,accountRec,accountOutput,records};
   }finally{
     await page.close();
   }
 };

 // 1. Run real Chromium manager + account requests on both bound slots.
 const slots=[];
 for(const [i,origin] of origins.entries()){
   slots.push(await openBound(browserBytes,BROWSER_SHA256,origin,'browser-slot-'+i));
 }
 const results=[];
 for(const entry of slots){
   if(checkpoint){
     // Verify private-only split-key issuer isolation and providerTarget preflight.
     const idJwks=await (await entry.slot.fetch(new Request(entry.origin+'/oauth/identity/jwks.json'))).json();
     assert.equal(idJwks.keys.length,2,'Expected exactly 2 private OpenID keys on '+entry.origin);
     assert.deepEqual(idJwks.keys.map(k=>k.kid).sort(),model.openid.keys.map(k=>k.kid).sort());
     const mcpJwks=await (await entry.slot.fetch(new Request(entry.origin+'/.well-known/jwks.json'))).json();
     assert.equal(mcpJwks.keys.length,1,'Expected exactly 1 MCP OAuth key on '+entry.origin);
     assert.deepEqual([mcpJwks.keys[0].kid,mcpJwks.keys[0].x],[entry.mcpJwk.kid,entry.mcpJwk.x]);
     await providerTarget({origin:entry.origin,bytes:browserBytes,candidate:BROWSER_SHA256,
       ledger:entry.ledgerSha256,send:(url,init)=>entry.slot.fetch(new Request(url,init))});
     console.log(entry.origin,'split-key isolation (2 OpenID / 1 MCP) and providerTarget preflight passed');
   }
   const r=await runBrowserOnSlot(entry,{runAccount:true});
   assert.equal(r.managerRec.claims.aud,entry.origin+'/mcp');
   assert.equal(r.managerRec.status,200);
   assert.equal(r.managerRec.installation,entry.imageSha256);
   assert.equal(r.managerRec.ledger,entry.ledgerSha256);

   assert.equal(r.accountRec.claims.aud,entry.origin+'/mcp');
   assert.equal(r.accountRec.status,200);
   assert.equal(r.accountRec.installation,entry.imageSha256);
   assert.equal(r.accountRec.ledger,entry.ledgerSha256);
   assert.equal(r.accountRec.responseData?.whoAmI?.authenticated,true);
   assert.equal(r.accountRec.responseData?.whoAmI?.isDelegatedAgent,true);
   assert.equal(r.accountRec.responseData?.whoAmI?.owner,sharedAccount.sub);
   assert.ok(r.accountRec.responseData?.whoAmI?.uri?.startsWith(sharedAccount.sub+'/agents/probe-'));
   assert.equal(r.accountRec.responseData?.userAgents?.owner,sharedAccount.sub);

   assert.match(r.accountOutput,/verified|revoked|tested/i);
   results.push(r);
   console.log(entry.origin,'Chromium manager (aud) + temporary assistant signQuery (aud) + revoke passed:',r.accountOutput.slice(0,90));
 }

 // 2. Replay real Chromium-signed headers across the two bound slots (must refuse 401).
 for(let i=0;i<slots.length;i++){
   const target=slots[i],foreign=results[1-i];
   for(const [label,rec] of [['manager buildBearer',foreign.managerRec],['account signQuery',foreign.accountRec]]){
     const res=await target.slot.fetch(new Request(target.origin+'/mcp',{
       method:'POST',
       headers:{authorization:rec.authorization,'content-type':'application/json'},
       body:mcpCall('who_am_i')
     }));
     assertWwwAuth(res,target.origin);
     console.log(target.origin,'refused cross-installation Chromium',label,'header from',foreign.origin,'(401)');
   }
 }

 // 3. Negative control on prior image: unaudienced browser buildBearer is refused (401).
 const controlSlot=await openBound(serverBytes,CONTROL_SHA256,origins[0],'control-prior');
 const control=await runBrowserOnSlot(controlSlot,{runAccount:false});
 assert.equal(control.managerRec.claims.aud,undefined,'Expected prior manager request to omit aud');
 assert.equal(control.managerRec.status,401,'Expected bound slot to refuse unaudienced prior manager request');
 assert.ok(control.managerRec.wwwAuth.includes(origins[0]+'/.well-known/oauth-protected-resource/mcp'));
 assert.ok(!control.managerRec.wwwAuth.includes(stable));
 console.log('Negative control:',CONTROL_SHA256.slice(0,8),'unaudienced Chromium manager request refused (401)');
}finally{
 await browser.close();
 for(const slot of opened)await slot.close();
 rmSync(folder,{recursive:true,force:true});
}
