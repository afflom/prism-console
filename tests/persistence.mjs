import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {createHash,randomBytes} from 'node:crypto';
import fs from 'node:fs';
const hash=object=>'blake3:'+Buffer.from(blake3(Buffer.from(JSON.stringify(object,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)))).toString('hex');
export async function persistence({page,origin,by,graphql,auth,probe,subject,handle,nonce,bundleSha256}){
 page.setDefaultTimeout(10500);
 const steps=['studio-schema-fields','prof-save-btn','acct-link-google-btn'];
 await page.goto(origin+'/#studio');
 await by('studio-op-select').selectOption('upsert_concern');
 const value='Isolated persistence observation';
 await by(steps[0]).getByLabel('summary',{exact:true}).fill(value);
 const [operation]=JSON.parse(await by('studio-payload-input').inputValue());
 assert.equal(operation.payload.summary,value);
 const feed=await page.evaluate(()=>fetch('/catalog/uor-foundation.json').then(r=>r.json()));
 assert.equal(feed.totalItems,feed.items.length);
 const catalog=[];
 for(const row of feed.items){
   for(const {kappa,...item} of [...row.embeds||[],row]){
     assert.equal(kappa,hash(item),item.id);
     catalog.push([item.id,kappa]);
   }
 }
 await page.goto(origin+'/#profile');
 const bio='Private revision '+handle;
 await by('prof-bio-input').fill(bio);
 await by('prof-visibility-select').selectOption('private');
 const change=page.waitForResponse(r=>r.url()===origin+'/mcp'&&r.request().postData()?.includes('updateUserAccount('));
 await by(steps[1]).click();assert.equal((await change).status(),200);
 const account=async()=>(await graphql('{ userAccount }',{},auth)).data.userAccount.account;
 assert.equal((await account()).profile.bio,bio);
 await page.evaluate(()=>localStorage.clear());
 await page.reload();
 await page.waitForFunction(v=>document.getElementById('prof-bio-input').value===v,bio);
 await page.goto(origin+'/#account');
 await by(steps[2]).click();
 const issuer=await by('acct-oidc-provider').inputValue();
 assert.equal(issuer,'https://accounts.google.com');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'acct-oidc-email');
 const tokenFor=async i=>{
   const claims={iss:issuer,sub:'observation-'+handle+'-'+i,aud:'prism-console-web.apps.googleusercontent.com',email:'identity'+i+'@example.test',
     email_verified:true,exp:Math.floor(Date.now()/1000)+600,nonce};
   const token=Buffer.from('{"alg":"RS256"}').toString('base64url')+'.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.fixture';
   probe.seed({token,claims:{...claims,exp:String(claims.exp)}});
   await by('acct-oidc-email').fill(claims.email);
   await by('acct-oidc-idtoken-input').fill(token);
   const write=page.waitForResponse(r=>r.url()===origin+'/mcp'&&r.request().postData()?.includes('updateUserAccount('));
   await by('acct-oidc-link-btn').click();assert.equal((await write).status(),200);
   await page.waitForFunction(()=>document.getElementById('acct-oidc-idtoken-input').value===''&&document.getElementById('acct-oidc-email').value==='');
   const saved=(await account()).linkedIdentities;
   assert.ok(saved.some(row=>row.email===claims.email&&row.verified===true));
   return token;
 };
 const tokens=[await tokenFor(1),await tokenFor(2)];
 assert.equal((await account()).linkedIdentities.filter(row=>row.verified===true).length,2);
 await page.evaluate(()=>localStorage.clear());
 await page.reload();
 await page.waitForFunction(h=>document.getElementById('noti-custody-text').textContent.includes(h),handle);
 const code_verifier=randomBytes(48).toString("base64url");
 const query=new URLSearchParams({client_id:origin+'/oauth/client-metadata.json',redirect_uri:origin+'/oauth/callback',
   state:randomBytes(24).toString('base64url'),response_type:'code',scope:'uor:read',resource:origin+'/mcp',code_challenge_method:'S256',
   code_challenge:createHash('sha256').update(code_verifier).digest('base64url')});
 const result=await page.goto(origin+'/oauth/authorize?'+query+'#ksel');
 assert.equal(result.status(),200,(await result.text()).slice(0,115));
 await page.waitForFunction(sub=>document.querySelector('#ksel')?.textContent.includes(sub),subject);
 const redirect_uri=query.get('redirect_uri'),client_id=query.get('client_id');
 await page.route(redirect_uri+'?**',route=>route.fulfill({status:200,contentType:'text/plain',body:'Return to client'}));
 await page.getByRole('button',{name:'Cancel'}).click();
 await page.waitForURL(redirect_uri+'?**');
 const denied=new URL(page.url()).searchParams;
 assert.equal(denied.get('state'),query.get('state'));assert.equal(denied.get('error'),'access_denied');
 await page.goto(origin+'/oauth/authorize?'+query+'#ksel');
 await page.waitForFunction(sub=>document.querySelector('#ksel')?.textContent.includes(sub),subject);
 await page.selectOption('#ksel',await page.locator('#ksel option').filter({hasText:subject}).first().getAttribute('value')||
    await page.locator('#ksel option').filter({hasText:subject}).first().textContent());
 await page.getByRole('button',{name:'Authorize'}).click();
 await page.waitForURL(redirect_uri+'?**');
 const callback=new URL(page.url()).searchParams,code=callback.get('code');
 assert.equal(callback.get('state'),query.get('state'));
 const signed=JSON.parse(Buffer.from(code.split('.')[1],'base64url'));
 assert.equal(signed.sub,subject);assert.equal(signed.pkce_s256,query.get('code_challenge'));assert.ok(!('dk' in signed));
 const exchange=params=>probe.fetch(origin+'/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({...params,client_id,resource:origin+'/mcp'}).toString()});
 const redeem={grant_type:'authorization_code',code,redirect_uri,code_verifier};
 const initial=await exchange(redeem);
 assert.equal(initial.status,200);
 const grant=await initial.json(),replayed=await exchange(redeem);
 const rotate={grant_type:'refresh_token',refresh_token:grant.refresh_token};
 const next=await exchange(rotate);
 assert.equal(next.status,200);
 const renewed=await next.json(),stale=await exchange(rotate);
 assert.notEqual(grant.refresh_token,renewed.refresh_token);
 const inspect=token=>probe.fetch(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},
   body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'who_am_i',arguments:{}}})});
 const prior=await inspect(grant.access_token),current=await inspect(renewed.access_token);
 const active=(await current.json()).result?.structuredContent;
 assert.equal(active?.authenticated,true);assert.equal(active.uri,subject);
 const exchangeChecks={denied:denied.get('error'),callbackState:callback.get('state')===query.get('state'),draftKeyIncluded:'dk' in signed,
    statuses:[initial.status,replayed.status,next.status,stale.status,prior.status,current.status],rotated:grant.access_token!==renewed.access_token,
    accountMatches:active.uri===subject};
 assert.deepEqual(exchangeChecks.statuses,[200,400,200,400,401,200]);
 const responses=[];
 for(const token of tokens){
   const authorization='Bearer '+token;
   const r=await probe.fetch(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json',authorization},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})});
   const who=(await r.json()).result?.structuredContent;
   assert.equal(who.authenticated,true);assert.equal(who.uri,subject);
   const summaries=(await graphql('query { prismSummaries }',{},authorization)).data?.prismSummaries;
   assert.ok(summaries&&!JSON.stringify(summaries).includes('1.34.0'));
   assert.ok(Array.isArray(summaries)&&summaries.length>0);
   assert.deepEqual(summaries,JSON.parse(await page.evaluate(()=>fetch('/mcp-snapshot.json').then(r=>r.text()))).prismSummaries);
   responses.push({authenticated:true,sameSubject:true,summaries:hash(summaries)});
 }
 const observations=[{id:'J-21-hoare-triple-persistence-and-protocol-closure',steps,operation,catalog,issuer,afterReload:true},
   {id:'J-28-multi-account-oidc-and-chatgpt-mcp-auth',steps:['#account#acct-oidc-link-btn','/oauth/authorize#ksel','/mcp#who_am_i','/mcp#prismSummaries'],
   responses,selectorMatched:true,verifiedLinks:2,exchangeChecks}];
 fs.writeFileSync('build/persistence-report.json',JSON.stringify({bundleSha256,scope:'Isolated Chromium, simulated ledger and Google tokeninfo, Prism OAuth client',observations},null,2));
}
