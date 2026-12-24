// Test only the capture format, with disposable synthetic contexts.
// This test neither contacts a provider nor awards a journey result.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertRedacted,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';
import {sharedBrowser} from '../verifier/combined-origin.mjs';
import {canonical} from '../verifier/canonical.mjs';
const image=readFileSync(sharedBrowser.projectionPath);
assert.equal(sha(image),sharedBrowser.projected);
const spec=journeySpec(image,'J-32-onboarding-oidc-link-and-verify');
const {id,postcondition}=spec;
const files=new Map();
const store={writeCanonical(record){
 const text=canonical(record),hash=sha(text);
 assertRedacted(text);
 files.set(hash,JSON.parse(text));
 return {hash};
}};
const session=id=>({id,clean:true,ledgerError:null,responsesOffLedger:0,pageErrors:[],
 ledgerHeaders:['synthetic'],evidenceForStep:()=>({fixture:true})});
const input={store,subject:{fixture:true},spec,sessionRec:session('action'),readbackRec:session('readback'),
 observed:{fixture:true}};
const result=sealJourneyObservation(input);
for(const hash of [result.recordHash,result.sessionTrace,result.readbackTrace]){
 const record=files.get(hash);
 assert.equal(record.id,id);
 assert.equal(record.postcondition,postcondition);
 assert.equal(sha(canonical(record)),hash);
}
const unsafe=[
 'id_token','?id_token=example','access_token=example','Bearer example',
 {id_token:'example'},{access_token:'example'},{nested:{id_token:'example'}},
 {privateKey:'example'},{d:'example'},{signatureBase64:'example'},{payloadBase64:'example'},postcondition
];
for(const value of unsafe){
 assert.throws(()=>sealJourneyObservation({...input,observed:{value}}),/credential or token marker/);
}
for(const text of [
 canonical({id:'different',postcondition}),canonical({id,postcondition:postcondition+' '}),
 canonical({id,postcondition,other:{postcondition}}),
 '{"id":"'+id+'","postcondition":"access_token","postcondition":'+JSON.stringify(postcondition)+'}',
 'id_token=example','access_token','not JSON id_token'
])assert.throws(()=>assertRedacted(text),/credential or token marker/);
assert.throws(()=>assertRedacted(canonical({id,postcondition}),['id_token']),/forbidden private value/);
console.log('Verified both traces and observation,',unsafe.length+8,'redaction controls refused');
