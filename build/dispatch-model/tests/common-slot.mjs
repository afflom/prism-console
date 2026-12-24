// Two disposable installations, intentionally sharing keys and client IDs.
// No DNS, provider session, live directory or remote ledger.
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {testAuthorities} from './identity-peers.mjs';
import {createHash,randomBytes,sign,generateKeyPairSync} from 'node:crypto';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {initialize} from '../publisher/storage.mjs';
import {openCommonSlot} from '../publisher/common-slot.mjs';
const replay=process.argv.includes('--replay');
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=readFileSync(replay?'build/common-replay.json':'build/common-host.json'),imageSha256=sha(bytes);
assert.equal(imageSha256,replay?'d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01':'f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6');
const image=JSON.parse(bytes);
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {ISSUER,INTEROP};');
const stable='https://prism.uor.foundation';
const {model,keys}=await disposableIssuer();
const folder=mkdtempSync(join(tmpdir(),'common-slot-'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const slots=[];
try{
 const origins=[model.origin,'https://second.test'];
 const pages=[];
 // Same disposable holder on both sites, so a directory miss cannot explain refusal.
 const holder=generateKeyPairSync('ed25519');
 const fixture={publicKey:holder.publicKey.export({format:'jwk'}),privateKey:holder.privateKey.export({format:'jwk'})};
 for(const origin of origins){
   const page=await browser.newPage({serviceWorkers:'block'});
   page.setDefaultTimeout(10000);
   pages.push(page);
   await page.route('**/*',async route=>{
     const url=route.request().url();
     if(url===origin+'/start'||model.openid.clients.some(c=>url.startsWith(c.redirect_uri+'?')))
       return route.fulfill({status:200,body:'local',contentType:'text/html'});
     if(!url.startsWith(origin+'/oauth/identity/authorize?'))return route.abort();
     const res=await slots[origins.indexOf(origin)].fetch(new Request(url));
     await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
   });
   await page.goto(origin+'/start');
   const publicKeyRaw=await page.evaluate(async fixture=>{
     const keyPair={
       publicKey:await crypto.subtle.importKey('jwk',fixture.publicKey,'Ed25519',true,['verify']),
       privateKey:await crypto.subtle.importKey('jwk',fixture.privateKey,'Ed25519',false,['sign'])
     };
     const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
     const op=indexedDB.open('uor-identity-custody-v1',1);
     op.onupgradeneeded=()=>op.result.createObjectStore('vault');
     const db=await new Promise((ok,fail)=>{op.onsuccess=()=>ok(op.result);op.onerror=fail});
     const tx=db.transaction('vault','readwrite');
     tx.objectStore('vault').put({publicKeyRaw,keyPair},'active');
     await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onerror=fail});db.close();return publicKeyRaw;
   },fixture);
   const modelBytes=Buffer.from(JSON.stringify(model).replaceAll(model.origin,origin));
   const ledgerSha256=randomBytes(32).toString('hex'),database=join(folder,ledgerSha256);
   initialize(database,ledgerSha256);
   const pair=generateKeyPairSync('ed25519'),subject='uor://fixture-holder',key=pair.publicKey.export({format:'jwk'}).x;
   const directory=fixtureDirectory({subject:'uor://issuer-fixture',publicKey:{raw:publicKeyRaw}});
   const {binding:identityPeer,calls}=testAuthorities({subject,key});
   const options={origin,modelBytes,modelSha256:sha(modelBytes),bytes,imageSha256,ledgerSha256,database,directory,identityPeer,openid:{keys}};
   await assert.rejects(openCommonSlot({...options,origin:'https://unreviewed.test'}),/Wrong installation origin/);
   await assert.rejects(openCommonSlot({...options,modelSha256:'0'.repeat(64)}),/Unreviewed/);
   const slot=await openCommonSlot(options);
   slots.push(slot);
   const serve=(path,init)=>slot.fetch(new Request(origin+path,init));
   const res=await serve('/.well-known/openid-configuration');
   assert.equal(res.status,200);
   assert.equal(res.headers.get('x-prism-installation'),imageSha256);
   assert.equal(res.headers.get('x-prism-ledger'),ledgerSha256);
   const discovery=await res.json();
   assert.equal(discovery.issuer,origin);
   assert.equal(discovery.jwks_uri,origin+model.openid.jwksPath);
   for(const path of ['authorization_endpoint','token_endpoint','userinfo_endpoint'])
     assert.equal(new URL(discovery[path]).origin,origin);
   assert.equal((await slot.fetch(new Request(stable+'/.well-known/openid-configuration'))).status,403);
   for(const path of ['/.well-known/oauth-authorization-server','/.well-known/oauth-protected-resource',
     '/.well-known/jwks.json','/oauth/authorize','/oauth/token','/oauth/client-metadata.json','/mcp','/graphql']){
     const blocked=await serve(path,['/mcp','/graphql'].includes(path)?
       {method:'POST',headers:{authorization:'Bearer foreign'}}:{});
     assert.equal(blocked.status,503,path);
     assert.equal(blocked.headers.get('cache-control'),'no-store');
   }
   const mcp=await serve('/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'get_workspace',arguments:{}}})});
   assert.equal((await mcp.json()).result.structuredContent.version,'1.52.0');
   async function ask(query,variables){
     const res=await serve('/mcp',{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})});
     assert.equal(res.headers.get('x-prism-ledger'),ledgerSha256);
     const result=(await res.json()).result.structuredContent;
     assert.ok(result.data&&!result.errors,result.code);
     return result.data;
   }
   const {prepareAccountEnrollmentStatement:p}=await ask('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:'fixture-holder',pk:key});
   const d={payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw:key,
     signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),pair.privateKey).toString('base64')};
   const {registerUserAccount}=await ask('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d});
   assert.equal(registerUserAccount.enrolled,true);
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),pair.privateKey).toString('base64url');
   const project=()=>serve(host.INTEROP.route,{method:'POST',headers:{authorization,'content-type':'application/json'},
     body:JSON.stringify({nonce:randomBytes(32).toString('base64url')})});
   const reply=await project(),out=await reply.json();
   assert.equal(reply.status,200,JSON.stringify([out.error,out.missing,calls]));
   assert.equal(out.verdict,'verified');
   assert.equal(out.statements.length,4);
   for(const record of out.statements)assert.equal(record.payload[1],origin);
   identityPeer.fault='wrong-origin';
   assert.equal((await project()).status,403);
   console.log(origin,'discovery, workspace and interop passed');
 }
 for(const [i,origin] of origins.entries()){
   const page=pages[i],other=1-i;
   const {client_id,redirect_uri}=model.openid.clients[i];
   const code_verifier=randomBytes(48).toString('base64url'),state=randomBytes(16).toString('hex');
   const query=new URLSearchParams({client_id,redirect_uri,response_type:'code',scope:'openid',state,
     code_challenge_method:'S256',code_challenge:createHash('sha256').update(code_verifier).digest('base64url')});
   await page.goto(origin+'/oauth/identity/authorize?'+query);
   await page.locator('#allow').click({timeout:5000});await page.waitForURL(redirect_uri+'?**',{timeout:5000});
   const callback=new URL(page.url()).searchParams;
   assert.equal(callback.get('state'),state);assert.equal(callback.get('iss'),origin);
   const code=callback.get('code');assert.ok(code);
   const send=(index,path,init)=>slots[index].fetch(new Request(origins[index]+'/oauth/identity/'+path,init));
   const exchange=index=>send(index,'token',{method:'POST',body:new URLSearchParams({client_id,redirect_uri,code,code_verifier,grant_type:'authorization_code'})});
   assert.equal((await exchange(other)).status,400);
   const tokens=await exchange(i);
   assert.equal(tokens.status,200);
   const {access_token,id_token}=await tokens.json();
   const info=(index,token)=>send(index,'userinfo',{headers:{authorization:'Bearer '+token}});
   assert.equal((await info(other,access_token)).status,401);
   assert.equal((await info(other,id_token)).status,401);
   assert.deepEqual(await (await info(i,access_token)).json(),{sub:'uor://issuer-fixture'});
   assert.equal((await exchange(i)).status,400);
   console.log(origin,'same-key cross-installation refusals passed');
 }
 assert.equal(host.ISSUER.discovery.issuer,stable);
 assert.equal(host.INTEROP.audience,stable);
}finally{
 await browser.close();
 for(const slot of slots)await slot.close();
 rmSync(folder,{recursive:true,force:true});
}
