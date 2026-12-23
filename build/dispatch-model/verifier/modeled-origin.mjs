// Review an image that serves another origin. The operator reviews a small
// public model of that origin and pins its digest. This file applies the model
// to an already reviewed Studio build, in named places only. The result must
// then assemble to exactly the bytes of the installed image, so a new origin
// needs no new pin here and a change outside the model is refused.
import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {digest} from './lowering.mjs';

export const stable='https://prism.uor.foundation',oauthPath='/artifacts/oauth-protocol-model.json',publisher='uor://uor.foundation';
const sha=x=>createHash('sha256').update(x).digest('hex'),hex=/^[0-9a-f]{64}$/;
// Every place where a rule names the origin it serves, by count.
const places={'oauth.resourceIndicator':2,'oauth.authorize':3,'oauth.exchange':2,'ingress.client':1,'ingress.authorize':2,
 'rpc.authenticationRequired':2,'edge.response':1};
export const originRules=[...Object.keys(places),'compiler.edgeHost','protocol.replay'];
// Later builds differ from the first ones in these named ways. The operator
// states which apply. The image never decides that, and any other combination
// than the one it was built with gives other bytes.
//  modeled-replay   the capability replay compares the modeled address
//  separate-issuer  the sign-in issuer keeps its own discovery document
//  kept-audience    see kept-audience.mjs
export const originChanges=['kept-audience','modeled-replay','separate-issuer'];
export function readOriginChanges(changes=[]){
 assert.ok(Array.isArray(changes)&&changes.every(name=>originChanges.includes(name)),'Unknown origin change');
 assert.deepEqual(changes,[...new Set(changes)].sort(),'Name each origin change once, in order');
 return changes;
}
const issuerPaths={issuer:'',authorization_endpoint:'/oauth/identity/authorize',token_endpoint:'/oauth/identity/token',
 userinfo_endpoint:'/oauth/identity/userinfo',jwks_uri:'/.well-known/jwks.json'};

// The address that a build serves. Only a reviewed origin model changes it.
export const servedOrigin=source=>new URL(source.models[oauthPath].protectedResourceMetadata.resource).origin;
// The address that the capability replay compares with. It may differ.
export function replayOrigin(source){
 const found=[];
 JSON.stringify(source.runtime.services['protocol.replay'],(key,value)=>{
   if(value?.$project?.[0]==='oauth.resourceIndicator'&&value.$project[1].endsWith('/mcp/'))found.push(value.$project[1]);
   return value;
 });
 assert.equal(found.length,1,'Unexpected resource in the capability replay');
 return new URL(found[0]).origin;
}
// The digest comes from the operator, never from the package under review.
export function readOriginModel(bytes,expected,changes){
 readOriginChanges(changes);
 assert.match(String(expected),hex,'No reviewed origin model');
 assert.equal(sha(bytes),expected,'The origin model was not reviewed');
 const model=JSON.parse(bytes),{origin,client,openid}=model;
 const site=new URL(origin),name=site.hostname;
 assert.ok(site.protocol==='https:'&&site.origin===origin&&!site.port&&name.includes('.')&&!name.endsWith('.')&&/[a-z]$/.test(name),'The model needs an exact HTTPS origin');
 // The translator resolves workers.dev names as the stable publisher.
 assert.ok(origin!==stable&&!/(^|\.)workers\.dev$/.test(name),'The origin is not isolated from stable');
 assert.ok(typeof client?.client_name==='string'&&client.client_name.trim()&&client.client_name.length<=128,'The client has no name');
 const expectedClient={client_id:origin+'/oauth/client-metadata.json',client_name:client.client_name,client_uri:origin,
   redirect_uris:[origin+'/oauth/callback'],grant_types:['authorization_code','refresh_token'],response_types:['code'],
   token_endpoint_auth_method:'none',scope:'uor:read uor:mutate uor:publish uor:admin'};
 const expectedModel={type:'prism.testnet.origin.v1',origin,peerAudience:origin,client:expectedClient};
 if(openid!==undefined){
   const {keys,clients}=openid??{};
   assert.ok(Array.isArray(keys)&&keys.length===2&&Array.isArray(clients)&&clients.length>0,'The issuer needs two keys and a client');
   const publicKeys=['RS256','EdDSA'].map((alg,i)=>{
     assert.ok(!Object.hasOwn(keys[i],'d'),'The issuer key has other fields');
     const key=createPublicKey({key:keys[i],format:'jwk'});
     assert.equal(key.asymmetricKeyType,i?'ed25519':'rsa');
     if(!i)assert.ok(key.asymmetricKeyDetails.modulusLength>=2048,'The issuer key is too short');
     return {...key.export({format:'jwk'}),alg,kid:'issuer-'+sha(key.export({format:'der',type:'spki'})),use:'sig'};
   });
   assert.equal(new Set(clients.map(c=>c.client_id)).size,clients.length,'An issuer client is repeated');
   const reviewedClients=clients.map(({client_id,redirect_uri,algorithm})=>{
     const url=new URL(redirect_uri);
     assert.ok(typeof client_id==='string'&&client_id.trim()&&['RS256','EdDSA'].includes(algorithm));
     assert.ok(url.protocol==='https:'&&url.href===redirect_uri&&!url.username&&!url.password&&!url.hash);
     assert.ok(!['code','state','error','iss'].some(key=>url.searchParams.has(key)));
     return {client_id,redirect_uri,algorithm};
   });
   expectedModel.openid={keys:publicKeys,clients:reviewedClients,...(Object.hasOwn(openid,'jwksPath')?{jwksPath:'/oauth/identity/jwks.json'}:{})};
 }
 assert.deepEqual(model,expectedModel,'The origin model has other fields');
 if(changes?.includes('separate-issuer'))assert.ok(openid?.jwksPath,'A separate issuer needs its own key path');
 return model;
}
const local=(value,origin)=>{
 let count=0;
 const visit=x=>typeof x==='string'?x.replace(/https:\/\/prism\.uor\.foundation(?=$|[/"])/g,()=>{count++;return origin}):
   Array.isArray(x)?x.map(visit):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,visit(v)])):x;
 return {value:visit(value),count};
};
const issuerDiscovery=({origin,openid},prior)=>{
 for(const [field,path] of Object.entries(issuerPaths))assert.equal(prior[field],stable+path,'Unexpected issuer '+field);
 const next=local(prior,origin);assert.equal(next.count,Object.keys(issuerPaths).length);
 return {...next.value,jwks_uri:origin+(openid.jwksPath??issuerPaths.jwks_uri)};
};
// One rule at the new origin. Its local names do not matter here.
function originRule(service,rule,model,changes){
 if(service==='protocol.replay'){
   const next=local(rule,model.origin);
   assert.equal(next.count,2,'Unexpected address in '+service);
   // One is the resource, the other the issuer that the metadata must name.
   const text=JSON.stringify(rule);
   for(const operand of ['"oauth.resourceIndicator","'+stable+'/mcp/"','"authorizationServerMetadata","issuer"]},"'+stable+'"'])
     assert.ok(text.includes(operand),'Unexpected comparison in '+service);
   return changes.includes('modeled-replay')?next.value:rule;
 }
 if(service!=='compiler.edgeHost'){
   const next=local(rule,model.origin);
   assert.equal(next.count,places[service],'Unexpected address in '+service);
   return next.value;
 }
 // The compiler pins the peer audience, and the issuer when there is one.
 const next=structuredClone(rule),only=error=>{const rows=next.output.checks.filter(c=>c.error===error);assert.equal(rows.length,1);return rows[0].unless};
 const guard=only('INVALID_INTEROP_POLICY');
 const peer=guard.$all?guard.$all.at(-1).$equal[1].$canonical:guard.$equal[1].$canonical.$data;
 if(guard.$all){
   for(const key of ['exchange','decisions','maxAgeSeconds'])
     assert.deepEqual(peer[key],{$get:[{$input:'peer'},key]});
 }
 assert.equal(peer.audience,stable);peer.audience=model.peerAudience;
 if(model.openid){
   const issuer=only('INVALID_ISSUER_POLICY').$all.at(-1).$equal[1].$canonical;
   issuer.$data=issuerDiscovery(model,issuer.$data);
 }
 return next;
}
// The source at the new origin. Rows and ports hold a digest for some rules,
// and each must match the reviewed rule before it is replaced.
export function originSource(source,{model,changes=[]},...tables){
 const next=structuredClone(source),{runtime}=next,oauth=next.models[oauthPath];
 for(const service of originRules){
   const prior=runtime.services[service],rule=originRule(service,prior,model,changes);
   for(const table of tables){
     const rows=table.filter(row=>row.service===service);
     assert.equal(rows.length,1);
     if(rows[0].layouts){assert.deepEqual(rows[0].layouts,[digest(prior)],service);rows[0].layouts=[digest(rule)];}
   }
   runtime.services[service]=rule;
 }
 assert.equal(runtime.interop.audience,stable);assert.equal(runtime.interop.publisher,publisher);assert.equal(runtime.interop.binding,'PRISM_IDENTITY_PEER');
 runtime.interop.audience=model.peerAudience;
 for(const field of ['authorizationServerMetadata','openidConfiguration','protectedResourceMetadata']){
   const changed=local(oauth[field],model.origin);
   assert.equal(changed.count,field==='protectedResourceMetadata'?3:4,'Unexpected address in '+field);
   oauth[field]=changed.value;
 }
 oauth.selfClientMetadata=model.client;
 if(model.openid){
   assert.equal(runtime.issuer.publisher,publisher);assert.equal(runtime.issuer.binding,'PRISM_OPENID');
   runtime.issuer.discovery=issuerDiscovery(model,runtime.issuer.discovery);
   if(!changes.includes('separate-issuer'))oauth.openidConfiguration=structuredClone(runtime.issuer.discovery);
   if(!model.openid.jwksPath)oauth.jwks={keys:model.openid.keys};
 }
 return next;
}
// The served documents, and the two policies inside the translator.
export function originAssets(assets,before,after){
 const documents={'/oauth-authorization-server.json':'authorizationServerMetadata','/oauth-protected-resource.json':'protectedResourceMetadata',
   '/oauth/client-metadata.json':'selfClientMetadata','/.well-known/jwks.json':'jwks'};
 const prior=before.models[oauthPath],next=after.models[oauthPath];
 for(const [path,field] of Object.entries(documents)){
   assert.equal(assets[path].bodyText,JSON.stringify(prior[field]),'Unexpected document '+path);
   assets[path].bodyText=JSON.stringify(next[field]);
 }
 const stamped=model=>JSON.stringify({...model,modelKappa:'blake3:'+Buffer.from(blake3(Buffer.from(canonical(model)))).toString('hex')});
 assert.equal(assets[oauthPath].bodyText,stamped(prior));
 assets[oauthPath].bodyText=stamped(next);
 const edge=assets['/artifacts/edge-translator-shim.js'];
 for(const policy of ['interop','issuer']){
   const [old,text]=[before,after].map(source=>JSON.stringify(source.runtime[policy]));
   assert.equal(edge.bodyText.split(old).length,2,'Unexpected '+policy+' policy in the translator');
   edge.bodyText=edge.bodyText.replace(old,()=>text);
 }
}
// Edits are replayed on the stable build first, so they must leave alone
// everything that the model decides.
export function checkOriginEdits(before,after,operations,model){
 assert.ok(!JSON.stringify(operations).includes(stable)&&!JSON.stringify(operations).includes(model.origin),'An edit names an origin');
 for(const service of originRules)assert.deepEqual(after.runtime.services[service],before.runtime.services[service],'An edit changes the origin rule '+service);
 for(const field of ['interop','issuer'])assert.deepEqual(after.runtime[field],before.runtime[field]);
 assert.deepEqual(after.models[oauthPath],before.models[oauthPath]);
}
