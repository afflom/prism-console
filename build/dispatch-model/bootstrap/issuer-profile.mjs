import assert from 'node:assert/strict';

// Route protocol choices through the compiler-checked OpenID discovery
// projection. Keep the signing interface restricted to openid independently.
export function installIssuerProfile(source,lib){
 const {discovery,requests}=source.runtime.issuer;
 const parts=lib.drivers.edgeHost;
 const i=parts.findIndex(p=>typeof p==='string'&&p.includes('function issuerForm('));
 let text=parts[i];
 function replace(before,after){
   assert.equal(text.split(before).length,2,before);
   text=text.replaceAll(before,after);
 }
 assert.equal(requests.maxNonce,512);
 replace('b.nonce.length<=512','b.nonce.length<=ISSUER.requests.maxNonce');
 for(const [field,value,target] of [
   ['response_type','code','response_types_supported'],
   ['code_challenge_method','S256','code_challenge_methods_supported'],
   ['response_mode','query','response_modes_supported'],
   ['grant_type','authorization_code','grant_types_supported']
 ]){
   assert.deepEqual(discovery[target],[value]);
   replace('.'+field+"!=='"+value+"'",'.'+field+'!==ISSUER.discovery.'+target+'[0]');
 }
 assert.deepEqual(discovery.scopes_supported,['openid']);
 for(const actor of ['a','b'])replace(actor+".scope!=='openid'",actor+'.scope!==ISSUER.discovery.scopes_supported[0]');
 replace("p.scope!=='openid')return issuerFailure('invalid_scope')",
   "p.scope!==ISSUER.discovery.scopes_supported[0])return issuerFailure('invalid_scope')");
 parts[i]=text;
 return ()=>{};
}
