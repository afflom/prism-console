import {checkShell} from './shell-cache.mjs';
// Multi-origin private MCP OAuth binding tests for common-mcp.json.
// Verifies stable defaults remain unchanged, unbound slots fail closed,
// bound slots enforce origin-scoped discovery/OAuth/audience checks across
// same-key installations, and injected client overrides are ignored.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {testAuthorities} from './identity-peers.mjs';
import {initialize} from '../publisher/storage.mjs';
import {openCommonSlot} from '../publisher/common-slot.mjs';
import {providerTarget} from './provider-target.mjs';

const COMMON_MCP_SHA256='897b1e4c177601c81b9d38c9b7f1f49302139c01afbc117a44263599e259e15f';
const stable='https://prism.uor.foundation';
const sha=b=>createHash('sha256').update(b).digest('hex');

const bytes=readFileSync('build/common-mcp.json');
const imageSha256=sha(bytes);
assert.equal(imageSha256,COMMON_MCP_SHA256,'Unexpected common-mcp.json digest');
const image=JSON.parse(bytes);
const edge=image.assets['/artifacts/edge-translator-shim.js'].bodyText;
const host=await loadHost(edge);

const discoveryPaths=[
 '/.well-known/oauth-protected-resource',
 '/.well-known/oauth-protected-resource/mcp',
 '/.well-known/oauth-authorization-server',
 '/oauth/client-metadata.json',
 '/oauth-protected-resource.json',
 '/oauth-authorization-server.json',
 '/.well-known/jwks.json'
];

function makeDirectToken(account,aud){
 const claims={sub:account.sub,publicKeyRaw:account.publicKeyRaw,iat:Math.floor(Date.now()/1000)};
 if(aud!==undefined)claims.aud=aud;
 const payload=Buffer.from(JSON.stringify(claims)).toString('base64url');
 const sig=sign(null,Buffer.from('uor1.'+payload),account.privateKey).toString('base64url');
 return 'uor1.'+payload+'.'+sig;
}

function makeCode({account,aud,clientId,redirectUri,codeChallenge,scope='uor:read',iat=Math.floor(Date.now()/1000)}){
 const claims={sub:account.sub,publicKeyRaw:account.publicKeyRaw,aud,client_id:clientId,redirect_uri:redirectUri,
   scope,iat,exp:iat+86400,refresh_exp:iat+2592000,pkce_s256:codeChallenge};
 const payload=Buffer.from(JSON.stringify(claims)).toString('base64url');
 const sig=sign(null,Buffer.from('uor1.'+payload),account.privateKey).toString('base64url');
 return {claims,payload,code:'uor_code1.'+payload+'.'+sig};
}

function mcpCall(name,args={}){
 return JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}});
}

function assertWwwAuth(res,origin){
 assert.equal(res.status,401);
 const header=res.headers.get('www-authenticate')??'';
 assert.ok(header.includes(origin+'/.well-known/oauth-protected-resource/mcp'),
   'Expected slot WWW-Authenticate metadata for '+origin+', got: '+header);
 assert.ok(!header.includes(stable),'Stable URL leaked in WWW-Authenticate: '+header);
}

const folder=mkdtempSync(join(tmpdir(),'common-mcp-slot-'));
const opened=[];
try{
 // 1. Verify stable default (installation === null) is unchanged.
 {
   const decoded=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'stable-check');
   const compiled=await host.compileKernel(decoded.wasmBytes);
   const dbPath=join(folder,'stable-ledger');
   const ledgerId=randomBytes(32).toString('hex');
   initialize(dbPath,ledgerId);
   const {openStorage}=await import('../publisher/storage.mjs');
   const db=openStorage(dbPath,ledgerId);
   const accountPair=generateKeyPairSync('ed25519');
   const stableAccount={sub:'uor://stable-fixture',publicKeyRaw:accountPair.publicKey.export({format:'jwk'}).x,privateKey:accountPair.privateKey};
   const dir=fixtureDirectory({subject:stableAccount.sub,publicKey:{raw:stableAccount.publicKeyRaw},role:'contributor'});
   const kernel={...decoded,compiled,manifest:image.manifest,publisherDirectory:dir,
     issuerBinding:{publisher:'uor://uor.foundation',storage:db.storage}};
   const send=async(path,init={})=>{
     const url=new URL(stable+path);
     return host.runKernelRequest(kernel,null,new Request(url,init),url);
   };
   try{
     const asMeta=await (await send('/.well-known/oauth-authorization-server')).json();
     assert.equal(asMeta.issuer,stable);
     assert.equal(asMeta.authorization_endpoint,stable+'/oauth/authorize');
     const prMeta=await (await send('/.well-known/oauth-protected-resource/mcp')).json();
     assert.equal(prMeta.resource,stable+'/mcp');
     const verifier=randomBytes(48).toString('base64url');
     const challenge=createHash('sha256').update(verifier).digest('base64url');
     const clientId=stable+'/oauth/client-metadata.json',redirectUri=stable+'/oauth/callback',resource=stable+'/mcp';
     const authRes=await send('/oauth/authorize?'+new URLSearchParams({
       response_type:'code',code_challenge_method:'S256',code_challenge:challenge,
       client_id:clientId,redirect_uri:redirectUri,resource,scope:'uor:read',state:'s'
     }),{headers:{accept:'application/json'}});
     assert.equal(authRes.status,200);
     assert.equal((await authRes.json()).resource,resource);
     const {code}=makeCode({account:stableAccount,aud:resource,clientId,redirectUri,codeChallenge:challenge});
     const tokRes=await send('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
       body:new URLSearchParams({grant_type:'authorization_code',client_id:clientId,redirect_uri:redirectUri,resource,code_verifier:verifier,code}).toString()});
     assert.equal(tokRes.status,200);
     const tokens=await tokRes.json();
     const whoRes=await send('/mcp',{method:'POST',headers:{authorization:'Bearer '+tokens.access_token,'content-type':'application/json'},body:mcpCall('who_am_i')});
     assert.equal(whoRes.status,200);
     assert.equal((await whoRes.json()).result.structuredContent.uri,stableAccount.sub);
     const replayRes=await send('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
       body:new URLSearchParams({grant_type:'authorization_code',client_id:clientId,redirect_uri:redirectUri,resource,code_verifier:verifier,code}).toString()});
     assert.equal(replayRes.status,400);
     const rotRes=await send('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
       body:new URLSearchParams({grant_type:'refresh_token',client_id:clientId,refresh_token:tokens.refresh_token,resource}).toString()});
     assert.equal(rotRes.status,200);
     console.log('Stable default (installation=null) OAuth unchanged');
   }finally{db.close()}
 }

 // 2. Shared account key across two disposable installations.
 const {model,keys}=await disposableIssuer();
 const origins=[model.origin,'https://second.test'];
 const accountPair=generateKeyPairSync('ed25519');
 const sharedAccount={sub:'uor://fixture-holder',publicKeyRaw:accountPair.publicKey.export({format:'jwk'}).x,privateKey:accountPair.privateKey};
 const directory=fixtureDirectory({subject:sharedAccount.sub,publicKey:{raw:sharedAccount.publicKeyRaw},role:'contributor'});

 const makeBinding=(origin,jwk)=>({
   origin,
   clientId:origin+'/oauth/client-metadata.json',
   resource:origin+'/mcp',
   redirectUri:origin+'/oauth/callback',
   key:jwk
 });

 // 3. Verify invalid authorization bindings are refused.
 {
   const origin=origins[0];
   const modelBytes=Buffer.from(JSON.stringify(model));
   const ledgerSha256=randomBytes(32).toString('hex'),database=join(folder,'bad-auth');
   initialize(database,ledgerSha256);
   const {binding:identityPeer}=testAuthorities({subject:sharedAccount.sub,key:sharedAccount.publicKeyRaw});
   const kp=generateKeyPairSync('ed25519');
   const goodJwk={...kp.publicKey.export({format:'jwk'}),kid:'mcp-bad-check'};
   const privJwk={...kp.privateKey.export({format:'jwk'}),kid:'mcp-bad-check'};
   const rsaJwk={...generateKeyPairSync('rsa',{modulusLength:2048}).publicKey.export({format:'jwk'}),kid:'rsa-check'};
   const baseOpts={origin,modelBytes,modelSha256:sha(modelBytes),bytes,imageSha256,ledgerSha256,database,directory,identityPeer,openid:{keys}};
   const goodAuth=makeBinding(origin,goodJwk);
   for(const bad of [
     {...goodAuth,origin:stable},
     {...goodAuth,origin:origins[1]},
     {...goodAuth,resource:stable+'/mcp'},
     {...goodAuth,clientId:stable+'/oauth/client-metadata.json'},
     {...goodAuth,redirectUri:stable+'/oauth/callback'},
     {...goodAuth,key:privJwk},
     {...goodAuth,key:rsaJwk},
     {...goodAuth,key:{...goodJwk,kid:''}}
   ]){
     await assert.rejects(openCommonSlot({...baseOpts,authorization:bad}),/Invalid authorization binding/);
   }
   console.log('Invalid authorization bindings refused (8/8)');
 }

 // 4. Verify unbound openCommonSlot (authorization: undefined) still fails closed.
 {
   const origin=origins[0];
   const modelBytes=Buffer.from(JSON.stringify(model));
   const ledgerSha256=randomBytes(32).toString('hex'),database=join(folder,'unbound');
   initialize(database,ledgerSha256);
   const {binding:identityPeer}=testAuthorities({subject:sharedAccount.sub,key:sharedAccount.publicKeyRaw});
   const slot=await openCommonSlot({origin,modelBytes,modelSha256:sha(modelBytes),bytes,imageSha256,ledgerSha256,database,directory,identityPeer,openid:{keys}});
   try{
     assert.equal((await slot.fetch(new Request(origin+'/oauth/register',{method:'POST'}))).status,503);
     for(const path of [...discoveryPaths,'/oauth/authorize','/oauth/token']){
       const res=await slot.fetch(new Request(origin+path));
       assert.equal(res.status,503,path);
       assert.equal(res.headers.get('cache-control'),'no-store',path);
     }
     for(const path of ['/mcp','/graphql']){
       const res=await slot.fetch(new Request(origin+path,{method:'POST',headers:{authorization:'Bearer foreign'}}));
       assert.equal(res.status,503,path);
       assert.equal(res.headers.get('cache-control'),'no-store',path);
     }
     console.log('Unbound slot fail-closed (12/12)');
   }finally{await slot.close()}
 }

 // 5. Open two bound private MCP slots sharing the same account key & directory.
 const slots=[];
 for(const [i,origin] of origins.entries()){
   const modelBytes=Buffer.from(JSON.stringify(model).replaceAll(model.origin,origin));
   const ledgerSha256=randomBytes(32).toString('hex'),database=join(folder,'bound-'+i);
   initialize(database,ledgerSha256);
   const {binding:identityPeer}=testAuthorities({subject:sharedAccount.sub,key:sharedAccount.publicKeyRaw});
   const mcpKeyPair=generateKeyPairSync('ed25519');
   const mcpJwk={...mcpKeyPair.publicKey.export({format:'jwk'}),kid:'mcp-slot-'+i};
   const authorization=makeBinding(origin,mcpJwk);
   const slot=await openCommonSlot({origin,modelBytes,modelSha256:sha(modelBytes),bytes,imageSha256,
     ledgerSha256,database,directory,identityPeer,openid:{keys},authorization});
   opened.push(slot);
   slots.push({origin,slot,ledgerSha256,authorization,mcpJwk});
 }

 const issued=[];
 for(const [i,entry] of slots.entries()){
   const {origin,slot,ledgerSha256,authorization,mcpJwk}=entry;
   const send=(path,init={})=>slot.fetch(new Request(origin+path,init));

   await checkShell(req=>slot.fetch(req),origin,bytes,imageSha256,ledgerSha256);
   // Retired dynamic registration must reach the kernel rejection on
   // a bound slot only. Other verbs and neighboring paths stay blocked.
   const retired=await send('/oauth/register',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
   assert.equal(retired.status,410);
   assert.equal(retired.headers.get('x-prism-ledger'),ledgerSha256);
   assert.equal(retired.headers.get('x-prism-installation'),imageSha256);
   assert.equal((await send('/oauth/register')).status,503);
   assert.equal((await send('/oauth/register/',{method:'POST'})).status,503);
   // Unknown oauth/well-known path remains blocked.
   const unknownRes=await send('/oauth/unknown');
   assert.equal(unknownRes.status,503);
   assert.equal(unknownRes.headers.get('cache-control'),'no-store');

   // Discovery on all 7 endpoints carries slot headers, zero stable refs, and slot JWKS.
   const docs=[];
   for(const path of discoveryPaths){
     const res=await send(path,{headers:{host:'prism.uor.foundation','x-forwarded-host':'prism.uor.foundation'}});
     assert.equal(res.status,200,origin+path);
     assert.equal(res.headers.get('x-prism-installation'),imageSha256,path);
     assert.equal(res.headers.get('x-prism-ledger'),ledgerSha256,path);
     const text=await res.text();
     assert.ok(!text.includes('prism.uor.foundation'),origin+path+' leaked stable origin');
     docs.push(JSON.parse(text));
   }
   for(const idx of [0,1,4]){
     assert.equal(docs[idx].resource,origin+'/mcp');
     assert.deepEqual(docs[idx].authorization_servers,[origin]);
   }
   for(const idx of [2,5]){
     assert.equal(docs[idx].issuer,origin);
     assert.equal(docs[idx].authorization_endpoint,origin+'/oauth/authorize');
     assert.equal(docs[idx].token_endpoint,origin+'/oauth/token');
     assert.equal(docs[idx].jwks_uri,origin+'/.well-known/jwks.json');
   }
   assert.equal(docs[3].client_id,authorization.clientId);
   assert.equal(docs[3].client_uri,origin);
   assert.deepEqual(docs[3].redirect_uris,[authorization.redirectUri]);
   assert.deepEqual(docs[6].keys.map(k=>[k.kid,k.x]),[[mcpJwk.kid,mcpJwk.x]]);

   // Distinct from OpenID /oauth/identity/jwks.json.
   const oidcJwks=await (await send('/oauth/identity/jwks.json')).json();
   assert.ok(!oidcJwks.keys.some(k=>k.kid===mcpJwk.kid),'MCP key leaked into identity JWKS');

   // providerTarget preflight passes directly through bound openCommonSlot.
   await providerTarget({origin,bytes,candidate:imageSha256,ledger:ledgerSha256,
     send:(url,init)=>slot.fetch(new Request(url,init))});

   // Positive OAuth 2.1 PKCE JSON + HTML consent + token exchange + replay refusal.
   const verifier=randomBytes(48).toString('base64url');
   const challenge=createHash('sha256').update(verifier).digest('base64url');
   const params={response_type:'code',code_challenge_method:'S256',code_challenge:challenge,
     client_id:authorization.clientId,redirect_uri:authorization.redirectUri,
     resource:authorization.resource,scope:'uor:read',state:'st-'+i,
     installationOrigin:stable};
   const htmlRes=await send('/oauth/authorize?'+new URLSearchParams(params),{headers:{accept:'text/html'}});
   assert.equal(htmlRes.status,200);
   assert.match(htmlRes.headers.get('content-security-policy'),/frame-ancestors 'none'/);
   assert.equal(htmlRes.headers.get('cache-control'),'no-store');
   const htmlText=await htmlRes.text();
   const consentModel=JSON.parse(htmlText.match(/id="model">([^<]+)<\/script>/)[1]);
   assert.equal(consentModel.claims.resource,origin+'/mcp');
   assert.ok(!htmlText.includes('prism.uor.foundation'));

   const authJson=await send('/oauth/authorize?'+new URLSearchParams(params),{headers:{accept:'application/json'}});
   assert.equal(authJson.status,200);
   assert.equal((await authJson.json()).resource,origin+'/mcp');

   // Stable resource & stable client_id refused on private slot authorize/token.
   const stableResAuth=await send('/oauth/authorize?'+new URLSearchParams({...params,resource:stable+'/mcp'}),{headers:{accept:'application/json'}});
   assert.equal(stableResAuth.status,400);
   const stableClientAuth=await send('/oauth/authorize?'+new URLSearchParams({...params,client_id:stable+'/oauth/client-metadata.json'}),{headers:{accept:'application/json'}});
   assert.equal(stableClientAuth.status,400);

   const {code}=makeCode({account:sharedAccount,aud:authorization.resource,
     clientId:authorization.clientId,redirectUri:authorization.redirectUri,codeChallenge:challenge});
   const exchange=body=>send('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
     body:new URLSearchParams({...body,installationOrigin:stable}).toString()});
   const stableResTok=await exchange({grant_type:'authorization_code',client_id:authorization.clientId,
     redirect_uri:authorization.redirectUri,resource:stable+'/mcp',code_verifier:verifier,code});
   assert.equal(stableResTok.status,400);
   const tokRes=await exchange({grant_type:'authorization_code',client_id:authorization.clientId,
     redirect_uri:authorization.redirectUri,resource:authorization.resource,code_verifier:verifier,code});
   assert.equal(tokRes.status,200,'token exchange failed on '+origin);
   const tokens=await tokRes.json();
   assert.equal((await exchange({grant_type:'authorization_code',client_id:authorization.clientId,
     redirect_uri:authorization.redirectUri,resource:authorization.resource,code_verifier:verifier,code})).status,400);

   // Positive OAuth MCP call.
   const mcpOauth=await send('/mcp',{method:'POST',headers:{authorization:'Bearer '+tokens.access_token,'content-type':'application/json'},
     body:mcpCall('who_am_i')});
   assert.equal(mcpOauth.status,200);
   const mcpId=(await mcpOauth.json()).result.structuredContent;
   assert.equal(mcpId.authenticated,true);
   assert.equal(mcpId.uri,sharedAccount.sub);

   // Positive refresh rotation + old access/refresh token refusal.
   const rotRes=await exchange({grant_type:'refresh_token',client_id:authorization.clientId,
     refresh_token:tokens.refresh_token,resource:authorization.resource});
   assert.equal(rotRes.status,200);
   const rotated=await rotRes.json();
   assert.equal((await exchange({grant_type:'refresh_token',client_id:authorization.clientId,
     refresh_token:tokens.refresh_token,resource:authorization.resource})).status,400);
   assert.equal((await send('/mcp',{method:'POST',headers:{authorization:'Bearer '+tokens.access_token,'content-type':'application/json'},body:mcpCall('who_am_i')})).status,401);
   const mcpRot=await send('/mcp',{method:'POST',headers:{authorization:'Bearer '+rotated.access_token,'content-type':'application/json'},body:mcpCall('who_am_i')});
   assert.equal(mcpRot.status,200);
   assert.equal((await mcpRot.json()).result.structuredContent.authenticated,true);

   // Positive direct Bearer uor1. with slot audience (both /mcp and origin).
   for(const aud of [origin+'/mcp',origin]){
     const tok=makeDirectToken(sharedAccount,aud);
     const mcpDir=await send('/mcp',{method:'POST',headers:{authorization:'Bearer '+tok,'content-type':'application/json'},body:mcpCall('who_am_i')});
     assert.equal(mcpDir.status,200,'direct /mcp failed for aud='+aud);
     assert.equal((await mcpDir.json()).result.structuredContent.authenticated,true);
     const gqlDir=await send('/graphql',{method:'POST',headers:{authorization:'Bearer '+tok,'content-type':'application/json'},
       body:JSON.stringify({query:'{ whoAmI }'})});
     assert.equal(gqlDir.status,200,'direct /graphql failed for aud='+aud);
     const gqlJson=await gqlDir.json();
     assert.equal(gqlJson.data?.whoAmI?.authenticated,true);
   }

   // Unaudienced same-key direct Bearer uor1. refused on both /mcp and /graphql.
   const noAud=makeDirectToken(sharedAccount,undefined);
   for(const [path,body] of [['/mcp',mcpCall('who_am_i')],['/graphql',JSON.stringify({query:'{ whoAmI }'})]]){
     assertWwwAuth(await send(path,{method:'POST',headers:{authorization:'Bearer '+noAud,'content-type':'application/json'},body}),origin);
   }

   // Stable-audienced direct Bearer uor1. refused on both /mcp and /graphql.
   for(const aud of [stable+'/mcp',stable]){
     const stableTok=makeDirectToken(sharedAccount,aud);
     for(const [path,body] of [['/mcp',mcpCall('who_am_i')],['/graphql',JSON.stringify({query:'{ whoAmI }'})]]){
       assertWwwAuth(await send(path,{method:'POST',headers:{authorization:'Bearer '+stableTok,'content-type':'application/json'},body}),origin);
     }
     // Injected client override fields cannot bypass audience check.
     const spoof=await send('/mcp?installationOrigin='+encodeURIComponent(stable),{
       method:'POST',
       headers:{
         authorization:'Bearer '+stableTok,
         'content-type':'application/json',
         host:'prism.uor.foundation',
         'x-forwarded-host':'prism.uor.foundation',
         installationorigin:stable
       },
       body:JSON.stringify({jsonrpc:'2.0',id:1,installationOrigin:stable,requireAudience:false,
         method:'tools/call',params:{name:'who_am_i',arguments:{}}})
     });
     assertWwwAuth(spoof,origin);
   }

   issued.push({verifier,challenge,code,rotated,authorization,directToken:makeDirectToken(sharedAccount,origin+'/mcp')});
   console.log(origin,'discovery, OAuth PKCE, direct Bearer, preflight, and override refusals passed');
 }

 // 6. Same-key cross-installation refusals between bridge.test and second.test.
 for(const [i,entry] of slots.entries()){
   const other=slots[1-i],foreign=issued[1-i];
   const {origin,slot}=entry;
   const send=(path,init={})=>slot.fetch(new Request(origin+path,init));

   assertWwwAuth(await send('/mcp',{method:'POST',headers:{authorization:'Bearer '+foreign.rotated.access_token,'content-type':'application/json'},body:mcpCall('who_am_i')}),origin);
   assertWwwAuth(await send('/mcp',{method:'POST',headers:{authorization:'Bearer '+foreign.directToken,'content-type':'application/json'},body:mcpCall('who_am_i')}),origin);
   assertWwwAuth(await send('/graphql',{method:'POST',headers:{authorization:'Bearer '+foreign.directToken,'content-type':'application/json'},body:JSON.stringify({query:'{ whoAmI }'})}),origin);

   const xAuth=await send('/oauth/authorize?'+new URLSearchParams({
     response_type:'code',code_challenge_method:'S256',code_challenge:foreign.challenge,
     client_id:foreign.authorization.clientId,redirect_uri:foreign.authorization.redirectUri,
     resource:foreign.authorization.resource,scope:'uor:read',state:'x'
   }),{headers:{accept:'application/json'}});
   assert.equal(xAuth.status,400);

   const xCode=await send('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
     body:new URLSearchParams({grant_type:'authorization_code',client_id:entry.authorization.clientId,
       redirect_uri:entry.authorization.redirectUri,resource:entry.authorization.resource,
       code_verifier:foreign.verifier,code:foreign.code}).toString()});
   assert.equal(xCode.status,400);

   const xRef=await send('/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
     body:new URLSearchParams({grant_type:'refresh_token',client_id:entry.authorization.clientId,
       refresh_token:foreign.rotated.refresh_token,resource:entry.authorization.resource}).toString()});
   assert.equal(xRef.status,400);

   console.log(origin,'refused all same-key credentials from',other.origin);
 }
}finally{
 for(const slot of opened)await slot.close();
 rmSync(folder,{recursive:true,force:true});
}
