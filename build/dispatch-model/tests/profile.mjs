import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import fs from 'node:fs';
export async function profile({page,origin,doc,bundleSha256,by,graphql,auth,subject,before,handle}){
 const open=async id=>{
   const details=page.locator('details:has(#'+id+')');
   if(!await details.evaluate(el=>el.open))await details.locator('summary').first().click();
 };
 const vault=()=>page.evaluate(async()=>{
   const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('uor-identity-custody-v1');req.onsuccess=()=>resolve(req.result);req.onerror=reject});
   const get=k=>new Promise((resolve,reject)=>{const r=db.transaction('keys').objectStore('keys').get(k);r.onsuccess=()=>resolve(r.result);r.onerror=reject});
   const keys=await get('vault-index');
   const out=[];
   for(const k of keys){const v=await get('vault:'+k);out.push({raw:v.publicKeyRaw,name:v.keyPair.privateKey.algorithm.name,type:v.keyPair.privateKey.type})}
   db.close();return out;
 });
 await page.goto(origin+'/#home');
 await by('noti-profile-btn').click();await by('pdrawer-nav-profile').click();
 await open('prof-create-key-btn');
 const initial=await vault();
 assert.ok(initial.some(k=>k.raw===before.publicKeyRaw&&k.type==='private'&&k.name==='Ed25519'));
 await by('prof-create-key-btn').click();
 await by('prof-handle-input').fill(handle);
 await by('prof-save-btn').click();
 await page.waitForTimeout(500);
 const contact='uor://contact-example',org='uor://fixture-group';
 await by('prof-org-input').fill(org);await by('prof-org-btn').click();
 await by('prof-org-list').getByText(org).waitFor();
 await by('prof-contact-input').fill(contact);await by('prof-contact-btn').click();
 await by('prof-contact-list').getByText(contact).waitFor();
 const choose=page.waitForEvent('filechooser');
 await by('prof-photo-upload-btn').click();
 await (await choose).setFiles({name:'logo.svg',mimeType:'image/svg+xml',buffer:Buffer.from(doc.assets['/favicon.ico'].bodyText)});
 await page.waitForFunction(()=>document.querySelector('#noti-profile-img').src.startsWith('data:image/'));
 await by('prof-visibility-select').selectOption('private');
 await by('prof-save-btn').click();
 const read=async()=>(await graphql('{ userAccount }',{},auth)).data.userAccount.account;
 let saved;
 for(let i=0;i<35;i++){
   saved=(await read()).profile;
   if(saved.avatarDataUrl&&saved.contacts.includes(contact)&&saved.orgs.includes(org))break;
   await page.waitForTimeout(160);
 }
 assert.ok(saved.avatarDataUrl?.startsWith('data:image/webp'));
 assert.equal(saved.visibility,'private');
 assert.ok(saved.contacts.includes(contact)&&saved.orgs.includes(org));
 await page.reload();
 await by('prof-contact-list').getByText(contact).waitFor();
 await by('prof-org-list').getByText(org).waitFor();
 assert.equal(await by('prof-handle-input').inputValue(),handle);
 const slots=['noti-profile-img','prof-avatar-img','pdrawer-avatar-img'];
 await page.waitForFunction(({slots,avatar})=>slots.every(id=>{const e=document.getElementById(id);return !e.hidden&&e.src===avatar&&e.naturalWidth===160&&e.naturalHeight===160}),{slots,avatar:saved.avatarDataUrl});
 await by('noti-profile-btn').click();await by('pdrawer-avatar-img').waitFor();
 await by('pdrawer-nav-account').click();
 await by('acct-vault-list').getByText(/Active/).waitFor();
 await open('set-agent-alias-input');
 const agent=generateKeyPairSync('ed25519'),publicKeyRaw=agent.publicKey.export({format:'jwk'}).x;
 const token=()=>{
   const payload=Buffer.from(JSON.stringify({publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const message='uor1.'+payload;
   return 'Bearer '+message+'.'+sign(null,Buffer.from(message),agent.privateKey).toString('base64url');
 };
 const agentName='fixture-helper';
 await by('set-agent-alias-input').fill(agentName);
 await by('set-agent-pk-input').fill(publicKeyRaw);
 await by('set-agent-role-select').selectOption('contributor');
 await by('set-agent-delegate-btn').click();
 await by('acct-agents-list').getByText(agentName).waitFor();
 const delegated=await graphql('{ whoAmI userAgents }',{},token());
 const bound=delegated.data?.userAgents?.agents?.find(a=>a.agentPublicKeyRaw===publicKeyRaw);
 assert.equal(bound?.role,'contributor');assert.equal(delegated.data.whoAmI.uri,subject+'/agents/'+agentName);
 const download=page.waitForEvent('download');
 await by('acct-export-btn').click();
 const file=await download;
 const copy=JSON.parse(fs.readFileSync(await file.path()));
 assert.deepEqual(Object.keys(copy).sort(),['exportedAt','profile','publicKeyRaw','subject']);
 assert.equal(copy.subject,subject);
 assert.equal(copy.publicKeyRaw,before.publicKeyRaw);
 assert.equal(copy.profile.avatarDataUrl,saved.avatarDataUrl);
 assert.ok(copy.profile.contacts.includes(contact)&&copy.profile.orgs.includes(org));
 await file.delete();
 const end=await vault();assert.deepEqual(end,initial);
 await by('acct-agents-list').getByRole('button',{name:'Revoke'}).click();
 await by('acct-agents-list').getByText(agentName).waitFor({state:'detached'});
 const postRevoke=await graphql('{ whoAmI userAgents }',{},token());
 assert.equal(postRevoke.status,401);
 const principal=await graphql('{ whoAmI }',{},token());
 assert.ok(principal.status===401||principal.data?.whoAmI?.authenticated===false);
 assert.notEqual(principal.data?.whoAmI?.uri,subject+'/agents/'+agentName);
 const observations=[
  {id:'J-07-profile-custody-onboarding',steps:['prof-create-key-btn','prof-handle-input','prof-save-btn','prof-org-input','prof-org-btn','prof-contact-input','prof-contact-btn'],
   evidence:{algorithm:initial[0].name,reloaded:['handle','orgs','contacts'],visibility:saved.visibility}},
  {id:'J-08-agent-delegation-settings',steps:['set-agent-alias-input','set-agent-pk-input','set-agent-role-select','set-agent-delegate-btn'],
   evidence:{role:bound.role,agent:bound.agentAlias,revokedStatus:postRevoke.status}},
  {id:'J-16-account-custody-and-assistants',steps:['pdrawer-nav-account','acct-vault-list','set-agent-delegate-btn','acct-export-btn'],
   evidence:{before:initial.length,after:end.length,exported:Object.keys(copy).sort(),sameOwner:copy.subject===subject}},
  {id:'J-17-profile-photo-and-humane-ux',steps:['pdrawer-nav-profile','prof-photo-upload-btn','prof-visibility-select','prof-save-btn'],
   evidence:{slots,width:160,height:160,visibility:saved.visibility,format:saved.avatarDataUrl.split(';')[0]}}];
 fs.writeFileSync('build/profile-report.json',JSON.stringify({bundleSha256,observations},null,2)+'\n');
 console.log('Reloaded private account profile, avatar, scoped assistant, public-key export and intact custody verified.');
}
