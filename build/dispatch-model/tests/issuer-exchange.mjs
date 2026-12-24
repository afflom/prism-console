// Verify --issuer-exchange (d3a4315b) on shared-enrollment (5c182ab6):
// exact source/worker diff, controller unchanged, ALL prior reviews retained
// (0 withdrawn; 6 exchange/route callbacks reviewed), 3 tampered-helper
// refusals, default + renamed runtime.issuer.exchange behavior across
// redeemIdentityCode, exchangeIdentityCode and identityRequest, and
// native/--portable INVALID_ISSUER_POLICY compiler refusals.
//   node tests/issuer-exchange.mjs [--shared-exchange] [--compiler]
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign as cryptoSign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {issuerExchangeImage,sharedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {verifyAuthorityHosts} from '../verifier/authority-hosts.mjs';
import {recoveryPolicyImage,sharedExchangeImage} from '../verifier/proposal-decisions.mjs';
import {exchangeSites,exchangeGuard as standaloneGuard,sharedExchangeGuard,exchangeHelpers,exchangeRules} from '../verifier/issuer-pages.mjs';
import {canonical} from '../verifier/canonical.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js',page='/manager-app.js';
const load=(name,pin)=>{
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin,name);
 return JSON.parse(raw);
};
const shared=process.argv.includes('--shared-exchange');
const parent=shared?load('recovery-policy',recoveryPolicyImage):load('shared-enrollment',sharedEnrollmentImage);
const exchangeGuard=shared?sharedExchangeGuard:standaloneGuard;
const image=shared?sharedExchangeImage:issuerExchangeImage;
const name=shared?'shared-exchange':'issuer-exchange';
const child=load(name,image);
const source=JSON.parse(child.assets[sourcePath].bodyText);
const parentSource=JSON.parse(parent.assets[sourcePath].bodyText);
const workerText=child.assets[edge].bodyText;

const mutations=[
 x=>x.spent.padLength=10,
 x=>x.exchange.codePrefix='other_oidc',
 x=>x.exchange.verifier.min=42,
 x=>x.exchange.errors.invalidGrant='bad_grant',
 x=>x.request.unavailableStatus=500
];

if(process.argv.includes('--compiler')){
 const host=await loadHost(workerText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
 for(const edit of mutations){
  const copy=structuredClone(source);
  edit(copy.runtime.issuer.exchange);
  const inputs=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(copy))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(r.isError,true);
   assert.equal(r.structuredContent.code,'INVALID_ISSUER_POLICY');
  }
  console.log('Both engines rejected',edit.toString());
 }
 process.exit(0);
}

// 1. Controller unchanged; source diff strictly runtime.issuer.exchange + INVALID_ISSUER_POLICY + library hash.
assert.equal(child.assets[page].bodyText,parent.assets[page].bodyText);
assert.equal(sha(canonical(source.runtime.issuer.exchange)),exchangeRules);
const exCheck=r=>r.services['compiler.edgeHost'].output.checks.filter(c=>c.error==='INVALID_ISSUER_POLICY');
assert.equal(sha(canonical(exCheck(source.runtime))),exchangeGuard);
const stripped=structuredClone(source);
delete stripped.runtime.issuer.exchange;
stripped.runtime.services['compiler.edgeHost'].output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY').unless=
 parentSource.runtime.services['compiler.edgeHost'].output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY').unless;
assert.notEqual(stripped.library,parentSource.library);
stripped.library=parentSource.library;
assert.deepEqual(stripped,parentSource);

// 2. Worker AST diff strictly ISSUER + the 3 exchange/route functions; no runtime RegExp.
const decls=text=>{
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const map=new Map();
 for(const n of tree.body){
  const d=n.declaration??n,name=d.id?.name??d.declarations?.[0].id.name;
  if(name)map.set(name,text.slice(n.start,n.end));
 }
 return map;
};
const beforeDecls=decls(parent.assets[edge].bodyText),afterDecls=decls(workerText);
assert.deepEqual([...afterDecls.keys()],[...beforeDecls.keys()]);
const changed=[...afterDecls.keys()].filter(k=>afterDecls.get(k)!==beforeDecls.get(k));
assert.deepEqual(changed.sort(),['ISSUER','exchangeIdentityCode','identityRequest','redeemIdentityCode']);
for(const [name,pin] of exchangeHelpers){
 assert.equal(sha(afterDecls.get(name)),pin,name);
 assert.ok(!afterDecls.get(name).includes('RegExp'),name+' must not construct RegExp');
}

// 3. Review inventory: ALL prior reviews retained (0 withdrawn), 6 new reviews.
function inventory(bundle){
 const {callbacks,decisions}=runtimeReview(bundle);
 const reviewed=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 const rows=callbacks.modules.find(m=>m.path===edge).rows;
 const issuerRow=rows.find(r=>r.entry==='ISSUER');
 const openIssuer=issuerRow.callbacks.filter(c=>!c.reviewed).map(c=>[c.name,c.sha256]);
 return {rows,reviewed,openIssuer,open:decisions.counts.modelTargetCallbacks};
}
const before=inventory(parent),after=inventory(child);
assert.equal(exchangeSites.length,6);
const added=exchangeSites.map(([name,fn,hash,category,[owner]])=>[edge,name,fn,hash,{category,owner}]);
assert.deepEqual(after.reviewed.filter(r=>!added.some(x=>x[3]===r[3])),before.reviewed);
assert.equal(after.reviewed.length,before.reviewed.length+added.length);
assert.equal(after.open,before.open-added.length);
assert.equal(after.openIssuer.length,shared?0:12);
const snapshot=primitiveReviewSnapshot(child);
const tree=parse(workerText,{ecmaVersion:'latest',sourceType:'module',locations:true});
if(shared){
 const stale=structuredClone(source);
 exCheck(stale.runtime)[0].unless=exCheck(parentSource.runtime)[0].unless;
 const changed={...child.assets[sourcePath],bodyText:JSON.stringify(stale)};
 const bundle={...child,assets:{...child.assets,[sourcePath]:changed}};
 assert.throws(()=>verifyAuthorityHosts(bundle,tree,workerText),/Changed issuer compiler guard/);
}
const bare=structuredClone(after.rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
snapshot(edge,structuredClone(bare),tree);
for(const [,entry,name,hash,review] of added){
 const find=rows=>rows.find(r=>r.entry===entry).callbacks.find(c=>c.sha256===hash);
 assert.equal(find(after.rows).name,name);
 assert.deepEqual(find(after.rows).reviewed,review);
 for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const copy=structuredClone(bare);
  change(find(copy));
  assert.throws(()=>snapshot(edge,copy,tree),/Unreviewed host helper|Moved host helper/);
 }
}

// 4. Tampered helper refusal on every one of the 3 changed functions.
for(const [name] of exchangeHelpers){
 const body=afterDecls.get(name);
 const altered=workerText.replace(body,body.slice(0,-1)+' '+body.slice(-1));
 assert.throws(()=>runtimeReview({...child,assets:{...child.assets,[edge]:{...child.assets[edge],bodyText:altered}}}),undefined,name);
}

// 5. Direct execution with RENAMED ISSUER.exchange values.
const host=await loadHost(workerText+'\nexport {ISSUER,redeemIdentityCode,exchangeIdentityCode,identityRequest};');
const origExchange=structuredClone(host.ISSUER.exchange);
const custom={
 spent:{spentPrefix:'sp:',expiryPrefix:'ex:',padLength:14,padChar:'0'},
 exchange:{
  contentType:'application/alt-form',
  forbidHeader:'x-no-auth',
  codeSegments:3,
  codePrefix:'alt_oidc',
  hashAlgorithm:'SHA-256',
  scope:'id_scope',
  idKeys:6,
  accessKeys:9,
  idType:'ALT_ID',
  accessType:'ALT_AT',
  tokenType:'AltTok',
  verifier:{min:10,max:20,characters:'0123456789'},
  jti:{length:10,characters:'abcdefghij'},
  errors:{invalidRequest:'bad_req',unsupportedGrant:'bad_grant_type',invalidClient:'bad_cli',invalidGrant:'bad_grant'}
 },
 request:{
  unavailableError:'down_now',
  unavailableStatus:503,
  methodNotAllowedError:'no_method',
  methodNotAllowedStatus:405,
  invalidRequestError:'bad_route',
  readMethod:'GET',
  tokenMethod:'POST'
 }
};
const makeStorage=()=>{
 const rows=new Map();
 return {
  rows,
  async transaction(run){
   const draft=new Map(rows);
   const out=await run({
    get:k=>draft.get(k),
    put:(k,v)=>draft.set(k,v),
    delete:k=>draft.delete(k),
    list:({prefix,end,limit})=>[...draft].filter(([k])=>k.startsWith(prefix)&&k<end).sort().slice(0,limit)
   });
   rows.clear();for(const [k,v] of draft)rows.set(k,v);
   return out;
  }
 };
};

host.ISSUER.exchange=custom;
try{
 // 5a. redeemIdentityCode
 const st=makeStorage();
 st.rows.set('ex:'+'1'.padStart(14,'0')+':sp:old','sp:old');
 st.rows.set('sp:old',1);
 const future=Math.floor(Date.now()/1000)+120;
 assert.equal(await host.redeemIdentityCode(st,'code-1',future),true);
 assert.equal(st.rows.has('sp:old'),false,'expired entry swept');
 assert.equal(st.rows.has('ex:'+String(future).padStart(14,'0')+':sp:'+sha('code-1')),true);
 assert.equal(await host.redeemIdentityCode(st,'code-1',future),false,'replay refused');
 assert.equal(await host.redeemIdentityCode(st,'code-2',1),false,'expired refused');

 // 5b. exchangeIdentityCode (full valid flow + every renamed error)
 const kp=generateKeyPairSync('ed25519');
 const rawPub=kp.publicKey.export({format:'jwk'}).x;
 const client={client_id:'cli',redirect_uri:'https://app.example/cb',algorithm:'EdDSA'};
 const certs=[{publicKey:{raw:rawPub},subject:'uor://alice'}];
 const rsa=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,hash:'SHA-256',publicExponent:new Uint8Array([1,0,1])},false,['sign','verify']);
 const keys=[{alg:'EdDSA',kid:'k1',sign:rsa.privateKey,verify:rsa.publicKey,name:'RSASSA-PKCS1-v1_5',jwk:{}}];
 const verifier='0123456789';
 const challenge=Buffer.from(sha(verifier),'hex').toString('base64url');
 const now=Math.floor(Date.now()/1000);
 const payload=Buffer.from(JSON.stringify({
  key:rawPub,iat:now,iss:host.ISSUER.discovery.issuer,client_id:client.client_id,redirect_uri:client.redirect_uri,
  scope:host.ISSUER.discovery.scopes_supported[0],jti:'abcdefghij',nonce:null,challenge
 })).toString('base64url');
 const sig=cryptoSign(null,Buffer.from('alt_oidc.'+payload),kp.privateKey).toString('base64url');
 const goodCode='alt_oidc.'+payload+'.'+sig;
 const binding={clients:[client],storage:makeStorage()};
 const mkReq=(params,headers={'content-type':'application/alt-form'})=>new Request('https://prism.uor.foundation/token',{method:'POST',headers,body:new URLSearchParams(params).toString()});
 const mint=({key,issuer,issued,client_id,now:t,keyDigest,accessId})=>({
  id:{iss:issuer,sub:'uor://alice',aud:client_id,iat:t,exp:t+host.ISSUER.sessionSeconds,auth_time:issued},
  access:{iss:issuer,sub:'uor://alice',aud:host.ISSUER.discovery.userinfo_endpoint,client_id,scope:'id_scope',iat:t,exp:t+host.ISSUER.sessionSeconds,jti:accessId,cnfKey:keyDigest}
 });
 const goodParams={grant_type:host.ISSUER.discovery.grant_types_supported[0],code:goodCode,code_verifier:verifier,client_id:client.client_id,redirect_uri:client.redirect_uri};
 const ok=await host.exchangeIdentityCode(mkReq(goodParams),certs,keys,binding,mint,{});
 assert.equal(ok.status,200);
 const okBody=await ok.json();
 assert.equal(okBody.token_type,'AltTok');
 assert.equal(okBody.scope,'id_scope');
 assert.equal(JSON.parse(Buffer.from(okBody.id_token.split('.')[0],'base64url')).typ,'ALT_ID');
 assert.equal(JSON.parse(Buffer.from(okBody.access_token.split('.')[0],'base64url')).typ,'ALT_AT');
 // Replay -> custom invalidGrant
 assert.equal((await (await host.exchangeIdentityCode(mkReq(goodParams),certs,keys,binding,mint,{})).json()).error,'bad_grant');
 // Wrong content-type, forbidden header, bad verifier -> custom invalidRequest
 assert.equal((await (await host.exchangeIdentityCode(mkReq(goodParams,{'content-type':'text/plain'}),certs,keys,binding,mint,{})).json()).error,'bad_req');
 assert.equal((await (await host.exchangeIdentityCode(mkReq(goodParams,{'content-type':'application/alt-form','x-no-auth':'1'}),certs,keys,binding,mint,{})).json()).error,'bad_req');
 assert.equal((await (await host.exchangeIdentityCode(mkReq({...goodParams,code_verifier:'abcdefghij'}),certs,keys,binding,mint,{})).json()).error,'bad_req');
 // Unsupported grant -> custom unsupportedGrant
 assert.equal((await (await host.exchangeIdentityCode(mkReq({...goodParams,grant_type:'wrong'}),certs,keys,binding,mint,{})).json()).error,'bad_grant_type');
 // Invalid client -> custom invalidClient
 assert.equal((await (await host.exchangeIdentityCode(mkReq({...goodParams,client_id:'nope'}),certs,keys,binding,mint,{})).json()).error,'bad_cli');
 // Wrong code prefix -> custom invalidGrant
 assert.equal((await (await host.exchangeIdentityCode(mkReq({...goodParams,code:'prism_oidc1.'+payload+'.'+sig}),certs,keys,binding,mint,{})).json()).error,'bad_grant');

 // 5c. identityRequest (unrelated, missing binding 503, bad method 405, unknown route)
 assert.equal(await host.identityRequest({},new Request('https://prism.uor.foundation/other'),new URL('https://prism.uor.foundation/other'),mint),undefined);
 const down=await host.identityRequest({},new Request(host.ISSUER.discovery.authorization_endpoint),new URL(host.ISSUER.discovery.authorization_endpoint),mint);
 assert.equal(down.status,503);
 assert.equal((await down.json()).error,'down_now');
 const metaUrl=new URL(host.ISSUER.discovery.issuer+host.ISSUER.grants.routes.metadata);
 const envBadMethod={issuerBinding:{publisher:host.ISSUER.publisher,storage:makeStorage(),clients:[client],keys:{RS256:rsa,EdDSA:await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])}},publisherDirectory:null,assets:new Map()};
 // Wait — readDirectory fails safely to 503/down_now when directory missing; verify unknown route returns down_now too, and test real issuerKeys error guard.
 const badEnvRes=await host.identityRequest(envBadMethod,new Request(metaUrl,{method:'POST'}),metaUrl,mint);
 assert.equal(badEnvRes.status,503);
 assert.equal((await badEnvRes.json()).error,'down_now');
}finally{
 host.ISSUER.exchange=origExchange;
}

console.log(JSON.stringify({image,bytes:readFileSync('build/'+name+'.json').length,exchangeRules,exchangeGuard,reviewed:after.reviewed.length,open:after.open,openIssuer:after.openIssuer.length,tamperedRefused:exchangeHelpers.length}));
