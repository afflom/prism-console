// Called in process by #35's isolated issuer. No live attestation.
import {canonical} from '../verifier/canonical.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {capturePublisherSteps} from './publisher-capture.mjs';
import {replayAdmission,publisherExpectations,verifyPublisherTrace} from '../verifier/publisher-machine.mjs';
import {inventory,outcomes} from '../verifier/machine-journeys.mjs';
export async function prepareReplay(bytes,installation){
 const bundle=JSON.parse(bytes);
 const policy=JSON.parse(readFileSync(new URL('../verifier/policy.json',import.meta.url)));
 const admission=await replayAdmission(bytes);
 const publisher=publisherExpectations(bundle,installation.origin,installation.jwksSha256,admission,installation.issuerDiscoverySha256,installation);
 if(installation.issuerDiscoverySha256&&!installation.oauthJwksSha256){
   const {origin,jwksSha256}=installation;
   const expected=publisher;
   assert.equal(expected.metadata[1].token_endpoint,origin+'/oauth/token');
   assert.equal(expected.servedMetadata[1].token_endpoint,origin+'/oauth/identity/token');
   assert.throws(()=>publisherExpectations(bundle,origin,jwksSha256,admission,'a'.repeat(64)),/Unverified issuer discovery/);
   assert.throws(()=>publisherExpectations(bundle,origin,jwksSha256,admission),/Unreviewed installation keys/);
   const fallback=publisherExpectations(bundle,origin,createHash('sha256').update(canonical(expected.jwks)).digest('hex'),admission);
   assert.deepEqual(fallback.metadata,expected.metadata);
   assert.equal(fallback.servedMetadata,undefined);
   assert.equal(fallback.issuerKeysSha256,undefined);
 }
 const context={bundle,policy,...inventory(bundle),publisher};
 let seq=0;
 return async send=>{
   const rows=await capturePublisherSteps(installation,send,()=>++seq);
   assert.deepEqual(rows.map(r=>r.id),['MJ-19','MJ-20','MJ-48']);
   for(const {id,evidence} of rows)outcomes(id,evidence.map(e=>e.value),context);
   if(publisher.servedMetadata){
     const docs=rows[0].evidence.map(e=>e.value);
     assert.notDeepEqual(...docs);
     for(const bad of [[docs[0],docs[0]],[docs[1],docs[1]],[docs[1],docs[0]]])
       assert.throws(()=>outcomes('MJ-19',bad,context),assert.AssertionError);
   }
   const count=rows.flatMap(r=>r.evidence.flatMap(e=>e.calls)).length;
   assert.equal(count,publisher.issuerKeysSha256?9:8);
   const {ledger,origin,slotSha256,packageManifestSha256,requestSha256}=installation;
   const environment={ledger,origin,...(packageManifestSha256?{slotSha256,packageManifestSha256,requestSha256}:{})};
   // Exercise the transport checks on the three recorded rows only.
   const checkTrace=values=>verifyPublisherTrace({scope:'publisher-testnet',environment,
     inventory:{calls:[]},observations:values.map(row=>({...row,handshake:[]})),comparisons:[],sweep:[]},
     ledger,origin,installation,bundle);
   checkTrace(rows);
   if(installation.oauthJwksSha256){
     for(const change of [call=>delete call.imageSha256,call=>call.imageSha256='0'.repeat(64)]){
       const bad=structuredClone(rows);
       change(bad[0].evidence[1].calls[0]);
       assert.throws(()=>checkTrace(bad),/Foreign installation header/);
     }
     await assert.rejects(capturePublisherSteps(installation,async req=>{
       const response=await send(req),headers=new Headers(response.headers);
       headers.delete('x-prism-installation');
       return new Response(response.body,{headers});
     },()=>++seq),/Foreign installation header/);
   }
   if(publisher.issuerKeysSha256){
     for(const change of [
       calls=>calls.pop(),calls=>calls.reverse(),calls=>calls[1].http=404,
       calls=>calls[1].ledgerSha256='0'.repeat(64),calls=>calls[1].origin='https://other.test'
     ]){
       const bad=structuredClone(rows);
       change(bad[1].evidence[1].calls);
       assert.throws(()=>checkTrace(bad),assert.AssertionError);
     }
     const values=rows[1].evidence.map(e=>e.value);
     for(const change of [
       pair=>delete pair.issuer,pair=>pair.namespace=pair.issuer,
       pair=>pair.issuer=pair.namespace,pair=>pair.issuer.keys.reverse()
     ]){
       const bad=structuredClone(values);
       change(bad[1]);
       assert.throws(()=>outcomes('MJ-20',bad,context),assert.AssertionError);
     }
   }
   for(const fault of ['foreign','absent']){
     await assert.rejects(capturePublisherSteps(installation,async req=>{
       const response=await send(req),headers=new Headers(response.headers);
       if(fault==='absent')headers.delete('x-prism-ledger');
       else headers.set('x-prism-ledger','0'.repeat(64));
       return new Response(response.body,{headers});
     },()=>++seq),/Worker ledger/);
   }
   console.log(count,'observed calls across MJ-19/20/48, two ledger refusals');
   return rows;
 };
}
