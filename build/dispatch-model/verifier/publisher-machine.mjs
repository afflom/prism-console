// Inputs come from the independent reviewer. A candidate summary or scope
// label alone cannot replace raw replay and installation authentication.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {installationDiscovery} from './installation-discovery.mjs';
import {canonical} from './canonical.mjs';
import {publisherLedger} from './publisher-ledger.mjs';
import {identify} from './subject.mjs';
import {assembleComponent} from './component.mjs';
import {runAdmission} from './evidence-review.mjs';
import {review,summarize} from './machine-journeys.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const policy=JSON.parse(readFileSync(new URL('./policy.json',import.meta.url)));
const verified=new WeakMap();

export function replayAdmission(bytes){
 const bundle=JSON.parse(bytes),read=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
 const component=assembleComponent(read('prism-runtime-library').kernel,read('prism-workspace-source'),Buffer.from(bundle.wasmBase64,'base64'));
 return runAdmission(bundle,identify(bytes.toString(),component).reviewSubject);
}

const namespacePath='/.well-known/jwks.json';
const issuerPath='/oauth/identity/jwks.json';
function selectedDiscovery(bundle,origin,pin){
 const {openidConfiguration:fallback}=JSON.parse(bundle.assets['/artifacts/oauth-protocol-model.json'].bodyText);
 if(pin===undefined)return fallback;
 const {issuer}=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
 assert.equal(issuer.binding,'PRISM_OPENID');
 assert.equal(sha(canonical(issuer.discovery)),pin,'Unverified issuer discovery');
 assert.deepEqual(issuer.discovery.scopes_supported,['openid']);
 assert.deepEqual(issuer.discovery.grant_types_supported,['authorization_code']);
 assert.equal(issuer.discovery.jwks_uri,origin+issuerPath);
 assert.equal(fallback.issuer,origin);
 assert.equal(fallback.token_endpoint,origin+'/oauth/token');
 assert.equal(fallback.authorization_endpoint,origin+'/oauth/authorize');
 assert.equal(fallback.jwks_uri,origin+namespacePath);
 assert.ok(!fallback.scopes_supported.includes('openid'));
 return issuer.discovery;
}
function separateIssuer(bundle,origin,pin){
 const openid=selectedDiscovery(bundle,origin,pin);
 return openid.scopes_supported.includes('openid')&&openid.jwks_uri===origin+issuerPath;
}

export function publisherExpectations(bundle,origin,jwksSha256,admission,pin,installation){
 const projection=installationDiscovery(installation);
 if(projection){
   assert.equal(sha(JSON.stringify(bundle)),installation.imageSha256);
   assert.equal(installation.origin,origin);
   assert.equal(installation.jwksSha256,jwksSha256);
   assert.equal(installation.issuerDiscoverySha256,pin);
   assert.deepEqual(admission.engines,['native','portable']);
   const codes=admission.contradictions.map(x=>x.code);
   assert.equal(admission.allPassed,codes.length===0);
   return {origin,...projection,standards:[admission.allPassed,codes]};
 }
 const url=new URL(origin);
 assert.ok(url.protocol==='https:'&&url.origin===origin&&url.hostname.replace(/\.$/,'')!=='prism.uor.foundation');
 const {authorizationServerMetadata:server,openidConfiguration:fallback,protectedResourceMetadata:resource,jwks}=
   JSON.parse(bundle.assets['/artifacts/oauth-protocol-model.json'].bodyText);
 const openid=selectedDiscovery(bundle,origin,pin);
 const active=openid.scopes_supported.includes('openid'),split=separateIssuer(bundle,origin,pin);
 for(const doc of [server,openid]){
   const prefix=doc===openid&&active?'/oauth/identity':'/oauth';
   assert.equal(doc.issuer,origin);
   assert.equal(doc.token_endpoint,origin+prefix+'/token');
   assert.equal(doc.jwks_uri,origin+(doc===openid&&split?issuerPath:namespacePath));
   assert.equal(doc.authorization_endpoint,origin+prefix+'/authorize');
 }
 if(active){
   const {issuer}=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
   assert.deepEqual(openid,issuer.discovery);
   assert.equal(openid.userinfo_endpoint,origin+'/oauth/identity/userinfo');
 }
 assert.equal(resource.resource,origin+'/mcp');
 assert.deepEqual(resource.authorization_servers,[origin]);
 assert.ok(jwks.keys.length>0);
 const body=bundle.assets[namespacePath].bodyText;
 assert.deepEqual(JSON.parse(body),jwks);
 if(split){
   // The separately verified receipt binds the issuer. The namespace
   // document remains part of the reviewed image on the original route.
   assert.equal(sha(body),'90d2ab7a4dfaa3481a8096d641a82db489aa28d4de70a539c68c538ccd0e836f');
   assert.match(jwksSha256,/^[a-f0-9]{64}$/);
   assert.notEqual(jwksSha256,sha(canonical(jwks)));
 }else assert.equal(sha(canonical(jwks)),jwksSha256,'Unreviewed installation keys');
 assert.deepEqual(admission.engines,['native','portable']);
 const codes=admission.contradictions.map(x=>x.code);
 assert.equal(admission.allPassed,codes.length===0);
 return {origin,metadata:[server,fallback,resource],...(pin?{servedMetadata:[server,openid,resource]}:{}),jwks,...(split?{issuerKeysSha256:jwksSha256}:{}),standards:[admission.allPassed,codes]};
}

// A receipt pins the image. Several serving packages can share that image.
// Accept an older receipt without package data only on its original path.
function packageIdentity(source){
 const fields=['requestSha256','packageManifestSha256','slotSha256'];
 if(!Object.hasOwn(source,'requestSha256')&&!Object.hasOwn(source,'packageManifestSha256'))return {};
 assert.ok(typeof source.origin==='string'&&source.origin,'Missing package origin');
 for(const key of fields){
   assert.match(source[key],/^[a-f0-9]{64}$/,key);
   assert.notEqual(source[key],'0'.repeat(64),key);
 }
 return Object.fromEntries(fields.map(key=>[key,source[key]]));
}

export function compareJourneyInstallations(browser,machine){
 assert.equal(browser.origin,machine.origin,'Journey origins differ');
 assert.deepEqual(packageIdentity(browser),packageIdentity(machine),'Journey packages differ');
}

export function verifyPublisherTrace(report,ledger,origin,installation={},bundle){
 assert.equal(report.scope,'publisher-testnet','Machine run is not a publisher Testnet observation');
 const projection=installationDiscovery(installation);
 if(projection){
   assert.equal(installation.origin,origin);
   assert.deepEqual(installation.ledger,ledger);
   assert.equal(sha(JSON.stringify(bundle)),installation.imageSha256);
 }
 const environment={ledger:publisherLedger(ledger),origin,...packageIdentity(installation)};
 assert.deepEqual(report.environment,environment);
 for(const call of [
   ...(report.inventory.parts??[report.inventory.calls]).flat(),
   ...report.observations.flatMap(r=>[...r.handshake,...r.evidence.flatMap(e=>e.calls)]),
   ...report.comparisons.flatMap(r=>r.calls),...report.sweep.flatMap(r=>r.calls)
 ]){
   assert.equal(call.ledgerSha256,ledger.ledgerSha256,'Missing or foreign ledger header');
   assert.equal(call.origin,origin,'Foreign machine endpoint');
   if(projection)assert.equal(call.imageSha256,installation.imageSha256,'Foreign installation header');
 }
 const split=projection||(bundle&&separateIssuer(bundle,origin,installation.issuerDiscoverySha256));
 const keyPaths=split?[namespacePath,issuerPath]:[namespacePath];
 for(const row of report.observations){
   const paths={'MJ-19':['/oauth-authorization-server.json','/.well-known/openid-configuration','/oauth-protected-resource.json'],
     'MJ-20':keyPaths}[row.id];
   if(paths)assert.deepEqual(row.evidence[1].calls.map(c=>[c.method,c.http]),paths.map(path=>['GET '+path,200]));
 }
 return environment;
}

// installation is the result of #35 verifyModeledInstallation. The key
// and raw capture pins must be independently authenticated by the reviewer.
export async function reviewPublisherMachine(bytes,raw,{installation,jwksSha256,captureSha256}){
 assert.equal(sha(bytes),installation.imageSha256);
 const {origin}=installation;
 assert.equal(typeof origin,'string','Missing verified installation origin');
 assert.equal(installation.jwksSha256,jwksSha256,'Unbound key set');
 const ledger=publisherLedger(installation.ledger);
 assert.equal(ledger.installationSha256,installation.receiptSha256);
 assert.equal(sha(raw),captureSha256,'Unreviewed machine capture');
 const bundle=JSON.parse(bytes),report=JSON.parse(raw);
 const environment=verifyPublisherTrace(report,ledger,origin,installation,bundle);
 assert.equal(report.kernelSha256,bundle.manifest.sha256);
 const admission=await replayAdmission(bytes);
 const expectations=publisherExpectations(bundle,origin,jwksSha256,admission,installation.issuerDiscoverySha256,installation);
 const verdict=review(report,bytes,policy,undefined,expectations);
 const result=Buffer.from(canonical({...summarize(report,verdict,[]),environment,captureSha256,jwksSha256}));
 const proof=Object.freeze({captureSha256});
 verified.set(proof,sha(result));
 return {result,proof};
}
export function requirePublisherReplay(proof,bytes){
 assert.equal(verified.get(proof),sha(bytes),'Missing independent publisher machine replay');
}
