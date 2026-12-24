// Compare an installation receipt with the request and the image it names, using
// the receipt fields in docs/evidence/publisher-bridge.md (#35). The receipt digest
// must come from the publisher's operator, not from the worker or the receipt.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {publisherLedger} from './publisher-ledger.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
export function verifyReceipt({image,request,receipt,receiptSha256,ledgerSha256}){
 for(const id of [receiptSha256,ledgerSha256])assert.match(id,/^[a-f0-9]{64}$/,'Expected a SHA-256 digest');
 assert.equal(sha(receipt),receiptSha256,'Receipt differs from the supplied digest');
 const asked=JSON.parse(request),found=JSON.parse(receipt),bundle=JSON.parse(image);
 const {publisher,imageSha256,entryPoint,entryPointSha256}=asked;
 assert.equal(asked.type,'prism.testnet.installation-request.v1');assert.equal(asked.scope,'isolated-testnet');
 assert.equal(sha(image),imageSha256,'Image differs from the installation request');
 assert.equal(sha(bundle.assets[entryPoint].bodyText),entryPointSha256,'Entry point differs from the installation request');
 assert.equal(found.ledgerSha256,ledgerSha256,'Receipt names another ledger');
 const {slotSha256,recoveryReportSha256}=found,ids=[ledgerSha256,slotSha256,recoveryReportSha256];
 for(const id of ids)assert.ok(typeof id==='string'&&/^[a-f0-9]{64}$/.test(id)&&!/^0+$/.test(id),'Malformed receipt digest');
 assert.equal(new Set([...ids,imageSha256,receiptSha256]).size,5,'Receipt digests are not distinct');
 const expected={type:'prism.publisher.installation.v1',publisher,scope:'isolated-testnet',status:'installed',
   requestSha256:sha(request),bundleSha256:imageSha256,entryPointSha256,ledgerSha256,slotSha256,recoveryReportSha256};
 assert.ok(Buffer.from(canonical(expected)).equals(receipt),'Receipt differs from the installation request');
 const ledger=publisherLedger({kind:'publisher-testnet',publisher,installationSha256:receiptSha256,ledgerSha256});
 if(!Object.hasOwn(asked,'authorization'))return {imageSha256,receiptSha256,ledger};
 const {origin}=asked.authorization;
 const site=new URL(origin);
 assert.ok(origin===site.origin&&site.protocol==='https:'&&!site.port&&!site.hostname.endsWith('.')&&
   !site.hostname.endsWith('.workers.dev')&&site.hostname!=='prism.uor.foundation');
 assert.deepEqual(asked.authorization,{origin,clientId:origin+'/oauth/client-metadata.json',
   resource:origin+'/mcp',redirectUri:origin+'/oauth/callback'});
 assert.equal(asked.interop.audience,origin);
 const client=JSON.parse(bundle.assets['/oauth/client-metadata.json'].bodyText);
 const oauth=JSON.parse(bundle.assets['/artifacts/oauth-protocol-model.json'].bodyText);
 const common=Object.hasOwn(asked,'oauthJwksSha256');
 if(common){
   const stable='https://prism.uor.foundation';
   assert.ok(typeof asked.oauthJwksSha256==='string'&&/^[a-f0-9]{64}$/.test(asked.oauthJwksSha256)&&!/^0+$/.test(asked.oauthJwksSha256),'Malformed oauthJwksSha256');
   assert.equal(new Set([...ids,imageSha256,receiptSha256,asked.oauthJwksSha256]).size,6,'Receipt digests are not distinct');
   assert.equal(client.client_id,stable+'/oauth/client-metadata.json');
   assert.deepEqual(client.redirect_uris,[stable+'/oauth/callback']);
   assert.equal(oauth.authorizationServerMetadata.issuer,stable);
   assert.equal(oauth.protectedResourceMetadata.resource,stable+'/mcp');
   return {imageSha256,receiptSha256,ledger,origin,authorization:asked.authorization,requestSha256:sha(request),slotSha256,oauthJwksSha256:asked.oauthJwksSha256};
 }
 assert.equal(client.client_id,asked.authorization.clientId);
 assert.deepEqual(client.redirect_uris,[asked.authorization.redirectUri]);
 assert.equal(oauth.authorizationServerMetadata.issuer,origin);
 assert.equal(oauth.protectedResourceMetadata.resource,asked.authorization.resource);
 return {imageSha256,receiptSha256,ledger,origin,authorization:asked.authorization,requestSha256:sha(request),slotSha256};
}
