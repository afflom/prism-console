export {bindSlotPackage} from "./slot-package.mjs";
// Offline only. The expected receipt digest must come from the Foundation
// operator via an authenticated channel independent of the slot under test.
import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {readTestnetOrigin} from './testnet-origin.mjs';
import {images} from './publisher-images.mjs';
import {parent,recoverParent} from './publisher-parent.mjs';
import {bundleReferences} from './publisher-head.mjs';
import {verifyStagingClosure} from './publisher-rehearsal.mjs';
import {publisherLedger} from './publisher-ledger.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const entry='/artifacts/edge-translator-shim.js';
export function installationRequest(bytes){
 return describe(bytes,images.testnet[1]);
}
// A separate unsigned input for the offline replacement rehearsal.
// verifyInstallation continues to authenticate only the operator pin.
export function rehearsalRequest(bytes){
 return describe(bytes,'574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660');
}
function describe(bytes,imageSha256,archive=recoverParent()){
 assert.equal(sha(archive),'4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01','Different recovery archive');
 const {inventoryDigest}=verifyStagingClosure({bundleBytes:bytes,expectedBundleSha256:imageSha256,
   expectedAssetCount:42,expectedParentRevision:parent.revision});
 const image=JSON.parse(bytes),previous=JSON.parse(archive);
 const parts=bundleReferences(bytes);
 return {
   type:'prism.testnet.installation-request.v1',unsigned:true,publisher:'uor://uor.foundation',
   scope:'isolated-testnet',changeStable:false,imageSha256,imageBytes:bytes.length,
   kernelSha256:image.manifest.sha256,sourceBlake3:image.manifest.sourceBlake3,
   inventoryDigest,partCount:parts.length,orderedReferencesSha256:sha(canonical(parts)),
   entryPoint:entry,entryPointSha256:sha(image.assets[entry].bodyText),
   bindings:{PRISM_DIRECTORY:'isolated directory',PRISM_OPENID:'durable isolated grant store',
     PRISM_WORKSPACE_LEDGER:'private service binding',PRISM_LEDGER_ID:'pinned ledger SHA-256'},
   recovery:{...parent,imageSha256:sha(archive),
     entryPointSha256:sha(Buffer.from(previous.assets[entry].bodyBase64,'base64'))}
 };
}

// Matching a request alone never returns a publisher ledger or installation.
// Only verifyInstallation below chooses the operator image and authenticates it.
export function checkReceiptFields(request,receiptBytes,trustedReceiptSha256){
 const {ledgerSha256,slotSha256,recoveryReportSha256}=JSON.parse(receiptBytes);
 const {publisher,imageSha256,entryPointSha256}=request;
 const ids=[ledgerSha256,slotSha256,recoveryReportSha256];
 for(const id of ids)assert.ok(typeof id==='string'&&/^[a-f0-9]{64}$/.test(id)&&!/^0+$/.test(id));
 assert.equal(new Set([...ids,imageSha256,trustedReceiptSha256]).size,5);
 const expected={type:'prism.publisher.installation.v1',publisher,
   requestSha256:sha(canonical(request)),scope:request.scope,status:'installed',
   bundleSha256:imageSha256,entryPointSha256,ledgerSha256,slotSha256,recoveryReportSha256};
 assert.ok(Buffer.from(canonical(expected)).equals(receiptBytes),'Receipt differs from requested installation');
}

export function verifyInstallation(bytes,receiptBytes,trustedReceiptSha256){
 return verifyReceipt(installationRequest(bytes),receiptBytes,trustedReceiptSha256);
}
function verifyReceipt(request,receiptBytes,trustedReceiptSha256){
 assert.match(trustedReceiptSha256,/^[a-f0-9]{64}$/);
 assert.ok(sha(receiptBytes)===trustedReceiptSha256,'Unauthenticated receipt bytes');
 checkReceiptFields(request,receiptBytes,trustedReceiptSha256);
 const {publisher,imageSha256}=request;
 const {ledgerSha256,slotSha256,recoveryReportSha256}=JSON.parse(receiptBytes);
 const ledger=publisherLedger({kind:'publisher-testnet',publisher,
   installationSha256:trustedReceiptSha256,ledgerSha256});
 return {imageSha256,receiptSha256:trustedReceiptSha256,slotSha256,recoveryReportSha256,ledger};
}

// Isolated discovery rehearsal only. The operator receipt pin is unchanged.
export function isolatedRequest(bytes){
 const request=describe(bytes,'d404262ad19ae9902bb29e83da6165f1837590f7dd4567c43fb9511af1fe7d91');
 const origin=JSON.parse(JSON.parse(bytes).assets['/oauth/client-metadata.json'].bodyText).client_uri;
 return {...request,authorization:{origin,clientId:origin+'/oauth/client-metadata.json',
   redirectUri:origin+'/oauth/callback',resource:origin+'/mcp'}};
}

export function peerRequest(bytes){
 const request=describe(bytes,'b8160a9262c1143399ca4800c1548e92aeb99275c10914ac459c1198bc8150aa');
 const origin=JSON.parse(JSON.parse(bytes).assets['/oauth/client-metadata.json'].bodyText).client_uri;
 const {interop}=JSON.parse(JSON.parse(bytes).assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
 assert.equal(interop.audience,origin);
 assert.equal(interop.binding,'PRISM_IDENTITY_PEER');
 request.bindings[interop.binding]='publisher-anchored identity authorities';
 return {...request,interop,authorization:{origin,clientId:origin+'/oauth/client-metadata.json',
   redirectUri:origin+'/oauth/callback',resource:origin+'/mcp'}};
}

// Supply the reviewed model and image pins independently of the slot.
// This path is deliberately separate from the historical operator request.
export function modeledRequest(bytes,modelBytes,{modelSha256,imageSha256},archive){
 const {origin,peerAudience,client,openid}=readTestnetOrigin(modelBytes,modelSha256);
 assert.match(imageSha256,/^[a-f0-9]{64}$/);
 const request=describe(bytes,imageSha256,archive);
 const {assets}=JSON.parse(bytes);
 const read=path=>JSON.parse(assets[path].bodyText);
 const {interop}=read('/artifacts/prism-workspace-source.json').runtime;
 assert.equal(interop.audience,peerAudience);
 assert.equal(interop.binding,'PRISM_IDENTITY_PEER');
 assert.equal(interop.publisher,request.publisher);
 const oauth=read('/artifacts/oauth-protocol-model.json');
 assert.deepEqual(oauth.selfClientMetadata,client);
 assert.deepEqual(read('/oauth/client-metadata.json'),client);
 assert.equal(oauth.authorizationServerMetadata.issuer,origin);
 assert.deepEqual(oauth.protectedResourceMetadata.authorization_servers,[origin]);
 assert.equal(oauth.protectedResourceMetadata.resource,origin+'/mcp');
 request.bindings[interop.binding]='publisher-anchored identity authorities';
 if(openid){
   const {issuer}=read('/artifacts/prism-workspace-source.json').runtime;
   assert.equal(issuer.binding,'PRISM_OPENID');
   assert.equal(issuer.publisher,request.publisher);
   // A bound PRISM_OPENID provider serves its own discovery. Without the
   // binding the edge falls back to the ordinary MCP authorization server.
   const fallback=oauth.openidConfiguration;
   if(openid.jwksPath&&fallback.token_endpoint===origin+'/oauth/token'){
     assert.equal(fallback.issuer,origin);
     assert.equal(fallback.authorization_endpoint,origin+'/oauth/authorize');
     assert.equal(fallback.jwks_uri,origin+'/.well-known/jwks.json');
     for(const server of [fallback,oauth.authorizationServerMetadata]){
       assert.deepEqual(server.grant_types_supported,['authorization_code','refresh_token']);
       assert.deepEqual(server.scopes_supported,['uor:read','uor:mutate','uor:publish','uor:admin']);
       assert.deepEqual(server.token_endpoint_auth_methods_supported,['none']);
     }
     assert.deepEqual(issuer.discovery.grant_types_supported,['authorization_code']);
     assert.deepEqual(issuer.discovery.scopes_supported,['openid']);
     assert.deepEqual(issuer.discovery.token_endpoint_auth_methods_supported,['none']);
     assert.deepEqual(issuer.discovery.id_token_signing_alg_values_supported,['RS256','EdDSA']);
   }else assert.deepEqual(issuer.discovery,fallback);
   if(openid.jwksPath){
     // Preserve the four namespace keys from the reviewed image.
     assert.equal(sha(assets['/.well-known/jwks.json'].bodyText),'90d2ab7a4dfaa3481a8096d641a82db489aa28d4de70a539c68c538ccd0e836f');
   }else assert.deepEqual(oauth.jwks,{keys:openid.keys});
   assert.deepEqual(read('/.well-known/jwks.json'),oauth.jwks);
   for(const [field,path] of Object.entries({issuer:'',authorization_endpoint:'/oauth/identity/authorize',
     token_endpoint:'/oauth/identity/token',userinfo_endpoint:'/oauth/identity/userinfo',jwks_uri:openid.jwksPath??'/.well-known/jwks.json'}))
     assert.equal(issuer.discovery[field],origin+path);
   request.openid=openid;
 }
 return {...request,modelSha256,interop,authorization:{origin,clientId:client.client_id,
   redirectUri:client.redirect_uris[0],resource:oauth.protectedResourceMetadata.resource}};
}

export function verifyModeledInstallation(bytes,modelBytes,pins,receiptBytes,trustedReceiptSha256,archive){
 const request=modeledRequest(bytes,modelBytes,pins,archive);
 assert.equal(sha(canonical(request)),pins.requestSha256,'Wrong reviewed request');
 const verified=verifyReceipt(request,receiptBytes,trustedReceiptSha256);
 const {assets}=JSON.parse(bytes);
 const bound=request.openid?.jwksPath&&!JSON.parse(assets['/artifacts/oauth-protocol-model.json'].bodyText)
   .openidConfiguration.scopes_supported.includes('openid');
 return {...verified,origin:request.authorization.origin,
   ...(bound?{issuerDiscoverySha256:sha(canonical(JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.issuer.discovery))}:{}),
   ...(request.openid?{jwksSha256:sha(canonical({keys:request.openid.keys}))}:{})};
}

// Shared images retain the stable defaults. The signed request selects a
// private projection without rewriting the image used for staging or review.
export function commonSlotRequest(bytes,modelBytes,oauthKeys,{modelSha256,imageSha256},archive){
 const {origin,peerAudience,client,openid}=readTestnetOrigin(modelBytes,modelSha256);
 assert.equal(openid?.jwksPath,'/oauth/identity/jwks.json');
 assert.match(imageSha256,/^[a-f0-9]{64}$/);
 const request=describe(bytes,imageSha256,archive);
 const {assets}=JSON.parse(bytes),read=name=>JSON.parse(assets['/artifacts/'+name+'.json'].bodyText);
 const {issuer,interop}=read('prism-workspace-source').runtime;
 const oauth=read('oauth-protocol-model'),stable='https://prism.uor.foundation';
 assert.equal(issuer.binding,'PRISM_OPENID');
 assert.equal(issuer.publisher,request.publisher);
 assert.equal(interop.binding,'PRISM_IDENTITY_PEER');
 assert.equal(interop.publisher,request.publisher);
 assert.equal(interop.audience,stable);
 assert.equal(issuer.discovery.issuer,stable);
 assert.equal(oauth.authorizationServerMetadata.issuer,stable);
 assert.equal(oauth.protectedResourceMetadata.resource,stable+'/mcp');
 assert.deepEqual(oauth.jwks,JSON.parse(assets['/.well-known/jwks.json'].bodyText));
 assert.equal(sha(assets['/.well-known/jwks.json'].bodyText),'90d2ab7a4dfaa3481a8096d641a82db489aa28d4de70a539c68c538ccd0e836f');
 const [key]=oauthKeys.keys;
 const pub=createPublicKey({key,format:'jwk'});
 assert.equal(pub.asymmetricKeyType,'ed25519');
 assert.ok(typeof key.kid==='string'&&key.kid.trim());
 assert.deepEqual(oauthKeys,{keys:[{...pub.export({format:'jwk'}),kid:key.kid,alg:'EdDSA',use:'sig'}]});
 assert.ok([...oauth.jwks.keys,...openid.keys].every(k=>k.x!==key.x),'Reused authorization key');
 request.bindings[interop.binding]='publisher-anchored identity authorities';
 return {...request,modelSha256,oauthJwksSha256:sha(canonical(oauthKeys)),openid,
   interop:{...interop,audience:peerAudience},authorization:{origin,clientId:client.client_id,
     redirectUri:client.redirect_uris[0],resource:origin+'/mcp'}};
}

export function verifyCommonInstallation(bytes,modelBytes,oauthKeys,pins,receiptBytes,trustedReceiptSha256,archive){
 const request=commonSlotRequest(bytes,modelBytes,oauthKeys,pins,archive);
 assert.equal(sha(canonical(request)),pins.requestSha256,'Wrong reviewed shared request');
 const verified=verifyReceipt(request,receiptBytes,trustedReceiptSha256);
 return {...verified,origin:request.authorization.origin,modelSha256:request.modelSha256,
   oauthJwksSha256:request.oauthJwksSha256,jwksSha256:sha(canonical({keys:request.openid.keys}))};
}
