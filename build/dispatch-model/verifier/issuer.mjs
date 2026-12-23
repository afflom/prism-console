// Recheck the signed receipts independently of the edge runtime, including
// discovery parity, the registered audience, public key identifiers and time.
import {createPublicKey,createHash,verify} from 'node:crypto';
import assert from 'node:assert/strict';
const digest=b=>createHash('sha256').update(b).digest('hex');
function decode(s){
 assert.match(s,/^[a-zA-Z0-9_-]+$/);
 const bytes=Buffer.from(s,'base64url');
 assert.equal(bytes.toString('base64url'),s);
 return bytes;
}
export function reviewIssuer(report,inspection,policy,expectedOrigin='https://prism.uor.foundation'){
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.equal(report.scope,'isolated publisher keys and SQLite');
 assert.deepEqual(report.discovery,policy.discovery);
 const issuer=new URL(policy.discovery.issuer);
 assert.equal(issuer.origin,expectedOrigin,'Unexpected issuer origin');
 assert.equal(issuer.protocol,'https:');
 assert.equal(issuer.origin,policy.discovery.issuer);
 for(const key of ['authorization_endpoint','token_endpoint','userinfo_endpoint','jwks_uri'])
   assert.equal(new URL(policy.discovery[key]).origin,issuer.origin);
 assert.deepEqual(report.refused,['unconfigured','publisher','no storage','no signing key','ambiguous client','client_id','redirect_uri',
   'code_challenge_method','code_challenge','response_type','scope','duplicate nonce','wrong verifier','signature','callback',
   'revoked consent','storage offline',...['RS256','EdDSA'].flatMap(k=>['concurrent duplicate','spent after reopen','id as bearer','revoked identity'].map(x=>k+' '+x))]);
 assert.equal(report.jwks.length,2);assert.equal(report.receipts.length,2);
 const nonces=new Set();
 for(const [index,alg]of ['RS256','EdDSA'].entries()){
   const jwk=report.jwks[index],r=report.receipts[index],client='client-'+alg;
   const common={alg,kid:jwk.kid,use:'sig',key_ops:['verify'],ext:true};
   assert.deepEqual(jwk,alg==='RS256'?{...common,kty:'RSA',n:jwk.n,e:'AQAB'}:{...common,kty:'OKP',crv:'Ed25519',x:jwk.x});
   const key=createPublicKey({key:jwk,format:'jwk'});
   if(index===0)assert.ok(key.asymmetricKeyDetails.modulusLength>=2048);
   assert.equal(jwk.kid,'issuer-'+digest(key.export({format:'der',type:'spki'})));
   assert.equal(r.algorithm,alg);assert.equal(r.client_id,client);
   assert.equal(decode(r.nonce).length,24);nonces.add(r.nonce);
   const parts=r.id_token.split('.');
   assert.equal(parts.length,3);
   const [h,p,s]=parts;
   assert.deepEqual(JSON.parse(decode(h)),{alg,kid:jwk.kid,typ:'JWT'});
   assert.equal(verify(index===0?'RSA-SHA256':null,Buffer.from(h+'.'+p),key,decode(s)),true);
   const claims=JSON.parse(decode(p));
   const {iat,auth_time}=claims,sub='uor://issuer-fixture';
   assert.ok(Number.isSafeInteger(iat)&&Number.isSafeInteger(auth_time)&&iat>=auth_time&&iat-auth_time<policy.codeSeconds&&auth_time>0);
   assert.deepEqual(claims,{iss:issuer.origin,sub,iat,auth_time,exp:iat+policy.sessionSeconds,aud:client,nonce:r.nonce});
   assert.deepEqual(r.userinfo,{sub});
 }
 assert.equal(nonces.size,2);
 return {algorithms:['RS256','EdDSA'],tokens:report.receipts.length,refusals:report.refused.length,publisherVerified:false};
}
export function issuerMutations(){
 return {'missing issuer':x=>delete x.discovery.issuer,'absent signing algorithm':x=>delete x.discovery.id_token_signing_alg_values_supported};
}
