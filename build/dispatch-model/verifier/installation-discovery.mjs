// The reviewer obtains the binding digest outside the candidate and its
// capture. Keep installation-specific documents separate from the raw image.
import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {publisherLedger} from './publisher-ledger.mjs';
import {readTestnetOrigin} from './testnet-origin.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const pin=x=>sha(canonical(x));
const stable='https://prism.uor.foundation';
const projections=new WeakMap();

// The caller first verifies the operator's signature, recovery and package.
// Reconstruct the discovery commitment from that verified result alone.
// Do not let the capture, worker or caller's key material supply any pin.
export function discoveryForHandoff(bytes,verified,{modelBytes,oauthKeys}){
 assert.equal(sha(bytes),verified.imageSha256,'Unexpected handoff image');
 if(!Object.hasOwn(verified,'oauthJwksSha256')){
   assert.equal(oauthKeys,undefined,'Unbound OAuth keys');
   return verified;
 }
 assert.ok(oauthKeys&&modelBytes,'Missing installation discovery inputs');
 const binding={type:'prism.publisher.discovery.v1',origin:verified.origin,ledger:publisherLedger(verified.ledger)};
 for(const k of ['imageSha256','receiptSha256','slotSha256','requestSha256','packageManifestSha256',
   'modelSha256','oauthJwksSha256']){
   const value=verified[k];
   assert.ok(typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&!/^0+$/.test(value),'Missing verified '+k);
   binding[k]=value;
 }
 return bindInstallationDiscovery(bytes,verified,modelBytes,oauthKeys,pin(binding));
}

export function bindInstallationDiscovery(bytes,verified,modelBytes,oauthKeys,expected){
 const {origin,imageSha256,receiptSha256,slotSha256}=verified;
 const ledger=publisherLedger(verified.ledger);
 assert.equal(ledger.installationSha256,receiptSha256);
 assert.equal(sha(bytes),imageSha256);
 assert.match(slotSha256,/^[a-f0-9]{64}$/);
 const modelSha256=sha(modelBytes),oauthJwksSha256=pin(oauthKeys);
 const binding={type:'prism.publisher.discovery.v1',origin,imageSha256,receiptSha256,slotSha256,
   ledger,modelSha256,oauthJwksSha256};
 for(const key of ['requestSha256','packageManifestSha256'])if(Object.hasOwn(verified,key))binding[key]=verified[key];
 assert.equal(pin(binding),expected,'Unverified installation discovery binding');
 const model=readTestnetOrigin(modelBytes,modelSha256);
 assert.equal(model.origin,origin);
 assert.equal(model.openid?.jwksPath,'/oauth/identity/jwks.json');
 const [key]=oauthKeys.keys;
 const pub=createPublicKey({key,format:'jwk'});
 assert.equal(pub.asymmetricKeyType,'ed25519');
 assert.ok(typeof key.kid==='string'&&key.kid.length);
 assert.deepEqual(oauthKeys,{keys:[{...pub.export({format:'jwk'}),alg:'EdDSA',use:'sig',kid:key.kid}]});
 const {assets}=JSON.parse(bytes);
 const oauth=JSON.parse(assets['/artifacts/oauth-protocol-model.json'].bodyText);
 const {issuer}=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
 assert.equal(issuer.binding,'PRISM_OPENID');
 assert.deepEqual(oauth.jwks,JSON.parse(assets['/.well-known/jwks.json'].bodyText));
 assert.ok([...oauth.jwks.keys,...model.openid.keys].every(k=>k.x!==key.x),'Reused authorization key');
 const local=doc=>JSON.parse(JSON.stringify(doc),(_,v)=>typeof v==='string'&&(v===stable||v.startsWith(stable+'/'))?
   origin+v.slice(stable.length):v);
 const server=local(oauth.authorizationServerMetadata),fallback=local(oauth.openidConfiguration);
 const resource=local(oauth.protectedResourceMetadata),openid=local(issuer.discovery);
 openid.jwks_uri=origin+model.openid.jwksPath;
 for(const doc of [server,fallback,openid]){
   const prefix=doc===openid?'/oauth/identity':'/oauth';
   assert.equal(doc.issuer,origin);
   assert.equal(doc.authorization_endpoint,origin+prefix+'/authorize');
   assert.equal(doc.token_endpoint,origin+prefix+'/token');
   assert.equal(doc.jwks_uri,origin+(doc===openid?model.openid.jwksPath:'/.well-known/jwks.json'));
 }
 assert.deepEqual(openid.scopes_supported,['openid']);
 assert.deepEqual(openid.grant_types_supported,['authorization_code']);
 assert.equal(openid.userinfo_endpoint,origin+'/oauth/identity/userinfo');
 assert.ok(!fallback.scopes_supported.includes('openid'));
 assert.equal(resource.resource,origin+'/mcp');
 assert.deepEqual(resource.authorization_servers,[origin]);
 const issuerDiscoverySha256=pin(openid),jwksSha256=pin({keys:model.openid.keys});
 for(const [k,v] of Object.entries({issuerDiscoverySha256,jwksSha256,modelSha256,oauthJwksSha256}))
   if(Object.hasOwn(verified,k))assert.equal(verified[k],v,'Changed '+k);
 const installation=Object.freeze({...verified,ledger:Object.freeze(ledger),issuerDiscoverySha256,jwksSha256,modelSha256,oauthJwksSha256});
 projections.set(installation,{metadata:[server,fallback,resource],servedMetadata:[server,openid,resource],
   jwks:structuredClone(oauthKeys),issuerKeysSha256:jwksSha256});
 return installation;
}

export function installationDiscovery(installation){
 return structuredClone(projections.get(installation));
}
