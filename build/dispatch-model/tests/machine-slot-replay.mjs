// Called in process by #35's isolated issuer. No live attestation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {capturePublisherSteps} from './publisher-capture.mjs';
import {replayAdmission,publisherExpectations} from '../verifier/publisher-machine.mjs';
import {inventory,outcomes} from '../verifier/machine-journeys.mjs';
export async function prepareReplay(bytes,installation){
 const bundle=JSON.parse(bytes);
 const policy=JSON.parse(readFileSync(new URL('../verifier/policy.json',import.meta.url)));
 const admission=await replayAdmission(bytes);
 const publisher=publisherExpectations(bundle,installation.origin,installation.jwksSha256,admission);
 const context={bundle,policy,...inventory(bundle),publisher};
 let seq=0;
 return async send=>{
   const rows=await capturePublisherSteps(installation,send,()=>++seq);
   assert.deepEqual(rows.map(r=>r.id),['MJ-19','MJ-20','MJ-48']);
   for(const {id,evidence} of rows)outcomes(id,evidence.map(e=>e.value),context);
   assert.equal(rows.flatMap(r=>r.evidence.flatMap(e=>e.calls)).length,8);
   for(const fault of ['foreign','absent']){
     await assert.rejects(capturePublisherSteps(installation,async req=>{
       const response=await send(req),headers=new Headers(response.headers);
       if(fault==='absent')headers.delete('x-prism-ledger');
       else headers.set('x-prism-ledger','0'.repeat(64));
       return new Response(response.body,{headers});
     },()=>++seq),/Worker ledger/);
   }
   console.log('Eight observed calls across MJ-19/20/48, two ledger refusals');
 };
}
