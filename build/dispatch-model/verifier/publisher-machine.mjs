// Inputs come from the independent reviewer. A candidate summary or scope
// label alone cannot replace raw replay and installation authentication.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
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

export function publisherExpectations(bundle,origin,jwksSha256,admission){
 const url=new URL(origin);
 assert.ok(url.protocol==='https:'&&url.origin===origin&&url.hostname.replace(/\.$/,'')!=='prism.uor.foundation');
 const {authorizationServerMetadata:server,openidConfiguration:openid,protectedResourceMetadata:resource,jwks}=
   JSON.parse(bundle.assets['/artifacts/oauth-protocol-model.json'].bodyText);
 const active=openid.scopes_supported.includes('openid');
 for(const doc of [server,openid]){
   const prefix=doc===openid&&active?'/oauth/identity':'/oauth';
   assert.equal(doc.issuer,origin);
   assert.equal(doc.token_endpoint,origin+prefix+'/token');
   assert.equal(doc.jwks_uri,origin+'/.well-known/jwks.json');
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
 assert.equal(sha(canonical(jwks)),jwksSha256,'Unreviewed installation keys');
 assert.deepEqual(JSON.parse(bundle.assets['/.well-known/jwks.json'].bodyText),jwks);
 assert.deepEqual(admission.engines,['native','portable']);
 const codes=admission.contradictions.map(x=>x.code);
 assert.equal(admission.allPassed,codes.length===0);
 return {origin,metadata:[server,openid,resource],jwks,standards:[admission.allPassed,codes]};
}

export function verifyPublisherTrace(report,ledger,origin){
 assert.equal(report.scope,'publisher-testnet','Machine run is not a publisher Testnet observation');
 assert.deepEqual(report.environment,{ledger:publisherLedger(ledger),origin});
 for(const call of [
   ...(report.inventory.parts??[report.inventory.calls]).flat(),
   ...report.observations.flatMap(r=>[...r.handshake,...r.evidence.flatMap(e=>e.calls)]),
   ...report.comparisons.flatMap(r=>r.calls),...report.sweep.flatMap(r=>r.calls)
 ]){
   assert.equal(call.ledgerSha256,ledger.ledgerSha256,'Missing or foreign ledger header');
   assert.equal(call.origin,origin,'Foreign machine endpoint');
 }
 for(const row of report.observations){
   const paths={'MJ-19':['/oauth-authorization-server.json','/.well-known/openid-configuration','/oauth-protected-resource.json'],
     'MJ-20':['/.well-known/jwks.json']}[row.id];
   if(paths)assert.deepEqual(row.evidence[1].calls.map(c=>[c.method,c.http]),paths.map(path=>['GET '+path,200]));
 }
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
 verifyPublisherTrace(report,ledger,origin);
 assert.equal(report.kernelSha256,bundle.manifest.sha256);
 const admission=await replayAdmission(bytes);
 const expectations=publisherExpectations(bundle,origin,jwksSha256,admission);
 const verdict=review(report,bytes,policy,undefined,expectations);
 const result=Buffer.from(canonical({...summarize(report,verdict,[]),environment:{ledger,origin},captureSha256,jwksSha256}));
 const proof=Object.freeze({captureSha256});
 verified.set(proof,sha(result));
 return {result,proof};
}
export function requirePublisherReplay(proof,bytes){
 assert.equal(verified.get(proof),sha(bytes),'Missing independent publisher machine replay');
}
