// Independent review of the two remaining edge identity groups INTEROP (12)
// and ISSUER (27) on worker d57cb58f (e78f20a3). Clears 17 shared adapters
// (8 INTEROP, 9 ISSUER) and keeps 22 policy-deciding callbacks open.
//   node tests/edge-identity-review.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks,runtimeReview} from '../verifier/runtime-interface.mjs';
import {openEdgeIdentity,reviewedEdgeIdentity} from '../verifier/edge-identity.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/issuer-transport.json');
assert.equal(sha(bytes),'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const bundle=JSON.parse(bytes);
const edgePath='/artifacts/edge-translator-shim.js';
const edgeText=bundle.assets[edgePath].bodyText;
const tree=parse(edgeText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const lines=edgeText.split('\n');
const lineStarts=[];let acc=0;for(const l of lines){lineStarts.push(acc);acc+=l.length+1;}
const offsetOf=c=>lineStarts[c.line-1]+c.column;

// 1. Complete inventory partition.
const review=runtimeReview(bundle);
const inv=classifyCallbacks(bundle);
const edgeMod=inv.modules.find(m=>m.path===edgePath);
assert.equal(reviewedEdgeIdentity.length,17);
assert.equal(openEdgeIdentity.length,22);

for(const entry of ['INTEROP','ISSUER']){
 const row=edgeMod.rows.find(r=>r.entry===entry);
 const open=row.callbacks.filter(c=>!c.category&&!c.reviewed).map(c=>[entry,c.name,c.sha256]);
 const expectedOpen=openEdgeIdentity.filter(x=>x[0]===entry);
 assert.deepEqual(open,expectedOpen,entry+' open callbacks mismatch');
 const expectedReviewed=reviewedEdgeIdentity.filter(x=>x[0]===entry);
 for(const [,name,digest,category,[holder]] of expectedReviewed){
  const node=tree.body.find(s=>(s.declaration??s).id?.name===holder);
  assert.ok(node,'Missing owner '+holder);
  const hits=row.callbacks.filter(c=>c.name===name&&c.sha256===digest&&
   offsetOf(c)>=node.start&&offsetOf(c)<node.end);
  assert.equal(hits.length,1,entry+' '+name+' '+digest);
  assert.equal(hits[0].reviewed?.category,category,entry+' '+name);
  assert.equal(hits[0].reviewed?.owner,holder,entry+' '+name);
 }
}
const interopOpen=review.decisions.modelTargets.find(g=>g.path===edgePath&&g.entry==='INTEROP');
const issuerOpen=review.decisions.modelTargets.find(g=>g.path===edgePath&&g.entry==='ISSUER');
assert.deepEqual([interopOpen.library,interopOpen.mixed],[4,0]);
assert.deepEqual([issuerOpen.library,issuerOpen.mixed],[18,0]);

// Extract named declarations/constants from the emitted worker.
const pick=(startToken,endToken)=>{
 const s=edgeText.indexOf(startToken);assert.ok(s>=0,'Missing '+startToken);
 const e=edgeText.indexOf(endToken,s);assert.ok(e>s,'Missing '+endToken);
 return edgeText.slice(s,e);
};
const b64u=buf=>Buffer.from(buf).toString('base64url');
const fromB64u=s=>new Uint8Array(Buffer.from(s,'base64url'));
const sha256Hex=async s=>createHash('sha256').update(s instanceof ArrayBuffer?new Uint8Array(s):s).digest('hex');
const TE=new TextEncoder(),TD=new TextDecoder('utf-8',{fatal:true});
const dirVal=(root,path)=>path.split('.').reduce((o,k)=>o==null?undefined:o[k],root);
const verifyEd25519=async(pubB64,sigB64,msgBytes)=>{
 const key=await crypto.subtle.importKey('raw',fromB64u(pubB64),{name:'Ed25519'},false,['verify']);
 return crypto.subtle.verify({name:'Ed25519'},key,fromB64u(sigB64),msgBytes);
};
const makeEd=async()=>{
 const kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
 const raw=b64u(new Uint8Array(await crypto.subtle.exportKey('raw',kp.publicKey)));
 return {raw,sign:async msg=>b64u(new Uint8Array(await crypto.subtle.sign({name:'Ed25519'},kp.privateKey,msg)))};
};

// 2. Real emitted-code behavioral tests of all 8 cleared INTEROP adapters.
const interopSrc=pick('const INTEROP=','async function execEffect(');
const buildInterop=new Function('runKernelRequest','TE','b64ToBytes','bytesToB64','sha256Hex','verifyEd25519','directoryValue',
 interopSrc+'\nreturn {INTEROP,projectionActor,projectionBytes,projectionRequest};');

const edNamespace=await makeEd(),edLocal=await makeEd(),edPeer=await makeEd(),edAccount=await makeEd();
const subject='uor://alice/device';
const bearerTok='Bearer uor1.test';
const mkKernel=({ok=true,errors=[],who=subject,account=true,profile=true}={})=>async(_e,_b,req)=>{
 const body=await req.json();
 assert.equal(req.method,'POST');
 assert.equal(req.headers.get('content-type'),'application/json');
 assert.equal(req.headers.get('authorization'),bearerTok);
 if(!ok)return new Response('boom',{status:500});
 if(errors.length)return new Response(JSON.stringify({errors}),{status:200,headers:{'content-type':'application/json'}});
 let data;
 if(body.query.includes('whoAmI'))data={whoAmI:{uri:who,authenticated:true}};
 else if(body.query.includes('userAccount'))data={userAccount:{account:account?{publicKeyRaw:edAccount.raw,revoked:false,subject:who}:null}};
 else data={resolveResource:profile?{publicKeyRaw:edAccount.raw,revoked:false,subject:who,uri:who+'/'+INTEROP.profileView}:null};
 return new Response(JSON.stringify({data}),{status:200,headers:{'content-type':'application/json'}});
};
const iMod=buildInterop(mkKernel(),TE,fromB64u,b64u,sha256Hex,verifyEd25519,dirVal);
const {INTEROP,projectionActor,projectionBytes,projectionRequest}=iMod;

// 2a. projectionActor :: c error paths (!ok and GraphQL errors).
await assert.rejects(()=>buildInterop(mkKernel({ok:false}),TE,fromB64u,b64u,sha256Hex,verifyEd25519,dirVal).projectionActor({},{},bearerTok));
await assert.rejects(()=>buildInterop(mkKernel({errors:[{message:'bad'}]}),TE,fromB64u,b64u,sha256Hex,verifyEd25519,dirVal).projectionActor({},{},bearerTok));
assert.deepEqual(await projectionActor({},{},bearerTok),{subject,key:edAccount.raw});

// 2b. projectionRequest :: A (keyBytes encoding) and d (answer formatter).
const goodNonce=b64u(crypto.getRandomValues(new Uint8Array(INTEROP.exchange.keyBytes)));
assert.equal(projectionBytes(goodNonce,INTEROP.exchange.keyBytes),true);
assert.equal(projectionBytes('short',INTEROP.exchange.keyBytes),false);
assert.equal(projectionBytes(goodNonce.slice(0,-1)+(goodNonce.at(-1)==='B'?'C':'B'),INTEROP.exchange.keyBytes),false);
for(const key of Object.keys(INTEROP.exchange.answers)){
 const [status,verdict]=INTEROP.exchange.answers[key];
 assert.ok(Number.isInteger(status)&&typeof INTEROP.exchange.errors[verdict]==='string'||verdict==='verified');
}
const badMethod=await projectionRequest({identityPeer:{}},{},new Request(INTEROP.audience+'/x',{method:'GET'}),new URL(INTEROP.audience+'/x'));
assert.equal(badMethod.status,INTEROP.exchange.answers.call[0]);
assert.equal(badMethod.headers.get('cache-control'),'private, no-store');
assert.equal((await badMethod.json()).verdict,INTEROP.exchange.answers.call[1]);

const badNonce=await projectionRequest({identityPeer:{publisher:INTEROP.publisher}},{},
 new Request(INTEROP.audience+'/x',{method:'POST',headers:{authorization:bearerTok,'content-type':'application/json'},body:JSON.stringify({nonce:'bad'})}),
 new URL(INTEROP.audience+'/x'));
assert.equal(badNonce.status,INTEROP.exchange.answers.call[0]);

// 2c. Full Ed25519-signed projectionRequest exercising u, A, b=>f[b].key, (s,i)=>[s,c[i]], (b,i)=>k[i]===f[b].key, ({payload,signature}).
const peerUri='uor://peer.example/user';
const revHex='a'.repeat(INTEROP.exchange.revision.length);
const mkPeer=(rotateOnSecond=false)=>{
 let calls=0;
 const signerByRole={namespace:edNamespace,local:edLocal,peer:edPeer};
 const peerObj={publisher:INTEROP.publisher};
 const roleResolve=role=>async({subject:subj,nonce,challenge,step,audience})=>{
  calls++;
  const hash=await sha256Hex(JSON.stringify([nonce,challenge,subj,edAccount.raw]));
  const now=Math.floor(Date.now()/1000);
  const values={
   type:INTEROP.type,aud:audience,ns:INTEROP.namespace,
   uri:role==='peer'?peerUri:INTEROP[role],step,q:nonce,c:challenge,k:hash,
   v:revHex,status:INTEROP.activeState,start:now,end:now+15
  };
  const payload=INTEROP.exchange.statement.map(k=>values[k]);
  const signature=await signerByRole[role].sign(TE.encode(JSON.stringify(payload)));
  if(rotateOnSecond&&calls===2)peerObj.peer={key:edAccount.raw,uri:peerUri,resolve:peerObj.peer.resolve};
  return {payload,signature};
 };
 for(const role of new Set(INTEROP.observations)){
  peerObj[role]={key:signerByRole[role].raw,resolve:roleResolve(role)};
 }
 peerObj.peer.uri=peerUri;
 return peerObj;
};
const validPeer=mkPeer(false);
const projUrl=new URL(INTEROP.route,INTEROP.audience);
const mkProjReq=(nonce=goodNonce)=>new Request(projUrl,{method:'POST',headers:{authorization:bearerTok,'content-type':'application/json'},body:JSON.stringify({[INTEROP.exchange.fields[0]]:nonce})});
const okRes=await projectionRequest({identityPeer:validPeer},{},mkProjReq(),projUrl);
assert.equal(okRes.status,200,'Expected verified projection exchange');
const okJson=await okRes.json();
assert.equal(okJson.verdict,'verified');
assert.equal(okJson.statements.length,INTEROP.observations.length);
for(const st of okJson.statements)assert.deepEqual(Object.keys(st).sort(),['payload','signature']);
const rotRes=await projectionRequest({identityPeer:mkPeer(true)},{},mkProjReq(),projUrl);
assert.equal(rotRes.status,403,'Rotated anchor key must be refused');
function textOf(cb){assert.ok(cb,'Missing callback');const s=offsetOf(cb);return edgeText.slice(s,s+cb.bytes);}
const uFn=new Function('return '+textOf(edgeMod.rows.find(r=>r.entry==='INTEROP').callbacks.find(c=>c.name==='u')))();
const nowSec=uFn();
assert.ok(Number.isInteger(nowSec)&&Math.abs(nowSec-Math.floor(Date.now()/1000))<=2);

// 3. Real emitted-code behavioral tests of all 9 cleared ISSUER adapters.
const issuerSrc=pick('const ISSUER=','const INTEROP=');
const rsaKp=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']);
const edIssKp=await crypto.subtle.generateKey({name:'Ed25519'},false,['sign','verify']);
const storage=new Map();
const mockStorage={
 transaction:async fn=>{
  const tx={
   get:async k=>storage.get(k),
   put:async(k,v)=>{storage.set(k,v)},
   delete:async k=>{storage.delete(k)},
   list:async({prefix})=>[...storage.entries()].filter(([k])=>k.startsWith(prefix))
  };
  return fn(tx);
 }
};
const client={client_id:'https://app.example/client.json',redirect_uri:'https://app.example/cb',algorithm:'RS256'};
const userKey=await makeEd();
const userSubject='uor://member/device';
const fakeDir={issuedCertificates:[{certificate:{subject:userSubject,publicKey:{raw:userKey.raw}}}]};
const buildIssuer=new Function('TE','TD','b64ToBytes','bytesToB64','sha256Hex','verifyEd25519','readDirectory',
 issuerSrc+'\nreturn {ISSUER,identityRequest,exchangeIdentityCode,openGrant};');
const iIss=buildIssuer(TE,TD,fromB64u,b64u,sha256Hex,verifyEd25519,d=>d);
const {ISSUER,identityRequest,exchangeIdentityCode,openGrant}=iIss;

const issuerEnv={
 issuerBinding:{
  publisher:ISSUER.publisher,
  storage:mockStorage,
  clients:[client],
  keys:{RS256:{privateKey:rsaKp.privateKey,publicKey:rsaKp.publicKey},EdDSA:{privateKey:edIssKp.privateKey,publicKey:edIssKp.publicKey}}
 },
 publisherDirectory:fakeDir,
 assets:new Map([[ISSUER.grants.routes.published,{body:TE.encode(JSON.stringify({jwks:{keys:[{kty:'OKP',crv:'Ed25519',kid:'pub'}]}}))}]])
};

// 3a. identityRequest :: c=>issuerClient (bad client refused with 503).
const badEnv={...issuerEnv,issuerBinding:{...issuerEnv.issuerBinding,clients:[{client_id:'bad'}]}};
const badMeta=await identityRequest(badEnv,new Request(ISSUER.discovery.issuer+ISSUER.grants.routes.metadata),new URL(ISSUER.discovery.issuer+ISSUER.grants.routes.metadata));
assert.equal(badMeta.status,503);

// 3b. identityRequest :: k=>k.jwk on JWKS endpoint (public JWKs only, no private fields).
const jwksUrl=new URL(ISSUER.discovery.issuer+ISSUER.grants.routes.keys);
const jwksRes=await identityRequest(issuerEnv,new Request(jwksUrl),jwksUrl);
assert.equal(jwksRes.status,200);
const jwks=await jwksRes.json();
assert.ok(jwks.keys.length>=2);
for(const k of jwks.keys){assert.equal(k.d,undefined);assert.ok(k.kty);}

// 3c. identityRequest :: x=>x.certificate + exchangeIdentityCode :: a=>a.publicKey.raw===b.key and k=>k.alg===d.algorithm.
const verifier='v'.repeat(43);
const challenge=b64u(new Uint8Array(await crypto.subtle.digest('SHA-256',TE.encode(verifier))));
const iat=Math.floor(Date.now()/1000)-5;
const jti='j'.repeat(43);
const mkCode=async(signer,nonce='n123')=>{
 const body=b64u(TE.encode(JSON.stringify({key:signer.raw,iat,iss:ISSUER.discovery.issuer,client_id:client.client_id,redirect_uri:client.redirect_uri,scope:ISSUER.discovery.scopes_supported[0],jti,nonce,challenge})));
 return 'prism_oidc1.'+body+'.'+await signer.sign(TE.encode('prism_oidc1.'+body));
};
const mintTokens=facts=>({
 id:{iss:facts.issuer,sub:userSubject,aud:facts.client_id,iat:facts.now,exp:facts.now+ISSUER.sessionSeconds,auth_time:facts.issued,nonce:facts.nonce},
 access:{iss:facts.issuer,sub:userSubject,aud:ISSUER.discovery.userinfo_endpoint,client_id:facts.client_id,scope:'openid',iat:facts.now,exp:facts.now+ISSUER.sessionSeconds,jti:facts.accessId,cnfKey:facts.keyDigest}
});
const tokenUrl=new URL(ISSUER.discovery.token_endpoint);
const goodCode=await mkCode(userKey);
const goodTokRes=await identityRequest(issuerEnv,new Request(tokenUrl,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:ISSUER.discovery.grant_types_supported[0],code:goodCode,code_verifier:verifier,client_id:client.client_id,redirect_uri:client.redirect_uri}).toString()}),tokenUrl,mintTokens);
assert.equal(goodTokRes.status,200);
const goodTok=await goodTokRes.json();
assert.ok(goodTok.id_token&&goodTok.access_token&&goodTok.token_type==='Bearer');

const stranger=await makeEd();
const badKeyCode=await mkCode(stranger);
const badTokRes=await identityRequest(issuerEnv,new Request(tokenUrl,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:ISSUER.discovery.grant_types_supported[0],code:badKeyCode,code_verifier:verifier,client_id:client.client_id,redirect_uri:client.redirect_uri}).toString()}),tokenUrl,mintTokens);
assert.equal(badTokRes.status,400);
assert.equal((await badTokRes.json()).error,'invalid_grant');

// 3d. openGrant :: name=>c.has(name) rejects forbidden client secret fields with invalid_client.
const secretName=ISSUER.grants.clientSecrets[0];
const grantSecret=await openGrant(issuerEnv,null,{pathname:ISSUER.grants.endpoint,method:'POST',headers:{'content-type':ISSUER.grants.contentType},bodyText:new URLSearchParams({grant_type:'authorization_code',[secretName]:'s'}).toString()},()=>false);
assert.equal(grantSecret.status,400);
assert.equal((await grantSecret.json()).error,'invalid_client');
const grantClean=await openGrant(issuerEnv,null,{pathname:ISSUER.grants.endpoint,method:'POST',headers:{'content-type':ISSUER.grants.contentType},bodyText:new URLSearchParams({grant_type:'authorization_code'}).toString()},()=>false);
assert.deepEqual(grantClean,{use:'code'});

// 3e. browserConsent & runConsentDialog pure predicates extracted from emitted code.
const issuerRow=edgeMod.rows.find(r=>r.entry==='ISSUER');
const getIssuerCb=digest=>textOf(issuerRow.callbacks.find(c=>c.sha256===digest));
const dedup1=new Function('item','return ['+JSON.stringify({publicKeyRaw:'a'})+'].some('+getIssuerCb('299dcfe4932c15d29150c06437a6e08aac2ca8b203c74838f34786f4fcf9b86d')+')');
assert.equal(dedup1({publicKeyRaw:'a'}),true);
assert.equal(dedup1({publicKeyRaw:'b'}),false);
const dedup2=new Function('publicKeyRaw','return ['+JSON.stringify({record:{publicKeyRaw:'a'}})+'].some('+getIssuerCb('bd5235f12e67e264417aa806a2ffe55eafb8f8e4b224f5034854fabce70e39a8')+')');
assert.equal(dedup2('a'),true);
assert.equal(dedup2('b'),false);
const matchAction=new Function('event','return '+JSON.stringify([{target:'ok',event:'click'}])+'.find('+getIssuerCb('a39aaed0e0757d019cfbae3e148182708adef6477c08fcf96c8cd0a057201eb8')+')');
assert.deepEqual(matchAction({currentTarget:{id:'ok'},type:'click'}),{target:'ok',event:'click'});
assert.equal(matchAction({currentTarget:{id:'ok'},type:'keydown'}),undefined);
assert.equal(matchAction({currentTarget:{id:'no'},type:'click'}),undefined);

// 4. Mutation & relocation refusal controls (all 17 cleared sites + 1 move = 18).
let refused=0;
for(const [entry,name,digest] of reviewedEdgeIdentity){
 const row=edgeMod.rows.find(r=>r.entry===entry);
 const cb=row.callbacks.find(c=>c.sha256===digest);
 const s=offsetOf(cb),body=edgeText.slice(s,s+cb.bytes);
 const mutatedBody=body.includes('===')?body.replace('===','!=='):body.includes('POST')?body.replace('POST','GET'):body.includes('private')?body.replace('private','public'):body.includes('1000')?body.replace('1000','1001'):body.includes('key')?body.replace('key','kex'):body.includes('jwk')?body.replace('jwk','jwks'):body.includes('certificate')?body.replace('certificate','cert'):body.includes('has(')?body.replace('has(','have('):body.includes('[s,c[i]]')?body.replace('[s,c[i]]','[c[i],s]'):body.includes('client_id')?body.replace('client_id','client_x'):body.replace('payload:c','payload:null');
 assert.notEqual(mutatedBody,body,'Failed to mutate '+entry+' '+name);
 const cloned=structuredClone(bundle);
 cloned.assets[edgePath].bodyText=edgeText.slice(0,s)+mutatedBody+edgeText.slice(s+cb.bytes);
 assert.throws(()=>runtimeReview(cloned),'Mutation not refused for '+entry+' '+name+' '+digest);
 refused++;
}
// Move one cleared site into a different top-level owner function.
{
 const moved=structuredClone(bundle);
 const target='()=>Math.floor(Date.now()/1000)';
 assert.equal(edgeText.split(target).length,2);
 const dest='function projectionBytes(';
 const swapped=edgeText.replace('u='+target+';','u=()=>0;').replace(dest,dest+'/*'+target+'*/');
 moved.assets[edgePath].bodyText=swapped;
 assert.throws(()=>runtimeReview(moved),'Moved site not refused');
 refused++;
}

console.log({
 counts:review.decisions.counts,
 cleared:reviewedEdgeIdentity.length,
 open:{INTEROP:interopOpen.library,ISSUER:issuerOpen.library,total:openEdgeIdentity.length},
 projectionExchangeOk:okRes.status===200,
 refused
});
